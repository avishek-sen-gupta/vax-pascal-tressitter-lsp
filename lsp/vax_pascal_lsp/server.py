"""VAX Pascal Language Server."""

from __future__ import annotations

import logging
import re
from typing import Optional

from lsprotocol import types as lsp
from pygls.lsp.server import LanguageServer

from .parser import create_parser, get_language

logger = logging.getLogger(__name__)

# VAX Pascal keywords for completion
VAX_PASCAL_KEYWORDS = [
    "AND", "AND_THEN", "ARRAY", "BEGIN", "CASE", "CONST", "DIV", "DO",
    "DOWNTO", "ELSE", "END", "EXTERN", "EXTERNAL", "FILE", "FOR",
    "FORWARD", "FORTRAN", "FUNCTION", "GOTO", "IF", "IN", "LABEL",
    "MOD", "MODULE", "NIL", "NOT", "OF", "OR", "OR_ELSE", "OTHERWISE",
    "PACKED", "PROCEDURE", "PROGRAM", "RECORD", "REM", "REPEAT", "SET",
    "STRING", "THEN", "TO", "TYPE", "UNTIL", "VALUE", "VAR", "VARYING",
    "WHILE", "WITH",
]

# VAX Pascal predeclared identifiers
VAX_PASCAL_BUILTINS = [
    # Types
    "INTEGER", "REAL", "CHAR", "BOOLEAN", "TEXT", "DOUBLE", "QUADRUPLE",
    "UNSIGNED", "INTEGER16", "INTEGER32", "INTEGER64", "CARDINAL",
    "SINGLE", "TIMESTAMP",
    # Constants
    "TRUE", "FALSE", "MAXINT",
    # Procedures
    "WRITE", "WRITELN", "READ", "READLN", "NEW", "DISPOSE",
    "PACK", "UNPACK", "RESET", "REWRITE", "GET", "PUT",
    "PAGE", "OPEN", "CLOSE", "DELETE", "FIND", "LOCATE",
    "TRUNCATE", "UPDATE", "UNLOCK",
    # Functions
    "ABS", "SQR", "SQRT", "SIN", "COS", "ARCTAN", "LN", "EXP",
    "ORD", "CHR", "PRED", "SUCC", "ODD", "EOF", "EOLN",
    "TRUNC", "ROUND", "LENGTH", "SUBSTR", "INDEX",
    "BIN", "OCT", "HEX", "SNGL", "DBL", "QUAD",
    "ADDRESS", "IADDRESS", "NEXT", "SIZE", "BITSIZE",
    "UPPER", "LOWER", "CARD",
]


class VaxPascalLanguageServer(LanguageServer):
    """Language server for VAX Pascal."""

    def __init__(self):
        super().__init__("vax-pascal-lsp", "0.1.0")
        self.parser = create_parser()
        self.language = get_language()
        self.trees: dict[str, object] = {}
        self.source: dict[str, str] = {}
        self._register_features()

    def _register_features(self):
        @self.feature(lsp.TEXT_DOCUMENT_DID_OPEN)
        def did_open(params: lsp.DidOpenTextDocumentParams):
            uri = params.text_document.uri
            text = params.text_document.text
            self.source[uri] = text
            tree = self.parser.parse(text.encode("utf-8"))
            self.trees[uri] = tree
            self._publish_diagnostics(uri, tree, text)

        @self.feature(lsp.TEXT_DOCUMENT_DID_CHANGE)
        def did_change(params: lsp.DidChangeTextDocumentParams):
            uri = params.text_document.uri
            for change in params.content_changes:
                if isinstance(change, lsp.TextDocumentContentChangeEvent_Type1):
                    self.source[uri] = change.text
                else:
                    self.source[uri] = change.text
            text = self.source[uri]
            tree = self.parser.parse(text.encode("utf-8"))
            self.trees[uri] = tree
            self._publish_diagnostics(uri, tree, text)

        @self.feature(lsp.TEXT_DOCUMENT_DID_CLOSE)
        def did_close(params: lsp.DidCloseTextDocumentParams):
            uri = params.text_document.uri
            self.trees.pop(uri, None)
            self.source.pop(uri, None)

        @self.feature(lsp.TEXT_DOCUMENT_COMPLETION)
        def completion(params: lsp.CompletionParams) -> lsp.CompletionList:
            return self._get_completions(params)

        @self.feature(lsp.TEXT_DOCUMENT_HOVER)
        def hover(params: lsp.HoverParams) -> Optional[lsp.Hover]:
            return self._get_hover(params)

        @self.feature(lsp.TEXT_DOCUMENT_DEFINITION)
        def definition(params: lsp.DefinitionParams) -> Optional[lsp.Location]:
            return self._get_definition(params)

        @self.feature(lsp.TEXT_DOCUMENT_REFERENCES)
        def references(
            params: lsp.ReferenceParams,
        ) -> list[lsp.Location]:
            return self._get_references(params)

        @self.feature(lsp.TEXT_DOCUMENT_DOCUMENT_SYMBOL)
        def document_symbol(
            params: lsp.DocumentSymbolParams,
        ) -> list[lsp.DocumentSymbol]:
            return self._get_document_symbols(params)

    def _publish_diagnostics(self, uri: str, tree, text: str):
        """Publish diagnostics from tree-sitter parse errors."""
        diagnostics = []
        self._collect_errors(tree.root_node, text, diagnostics)
        self.text_document_publish_diagnostics(
            lsp.PublishDiagnosticsParams(uri=uri, diagnostics=diagnostics)
        )

    def _collect_errors(self, node, text: str, diagnostics: list):
        """Recursively collect ERROR and MISSING nodes as diagnostics."""
        if node.type == "ERROR" or node.is_missing:
            start = lsp.Position(
                line=node.start_point[0], character=node.start_point[1]
            )
            end = lsp.Position(
                line=node.end_point[0], character=node.end_point[1]
            )
            msg = "Syntax error"
            if node.is_missing:
                msg = f"Missing {node.type}"
            elif node.text:
                snippet = node.text.decode("utf-8", errors="replace")[:50]
                msg = f"Syntax error near '{snippet}'"
            diagnostics.append(
                lsp.Diagnostic(
                    range=lsp.Range(start=start, end=end),
                    severity=lsp.DiagnosticSeverity.Error,
                    source="vax-pascal-lsp",
                    message=msg,
                )
            )
        for child in node.children:
            self._collect_errors(child, text, diagnostics)

    def _get_completions(
        self, params: lsp.CompletionParams
    ) -> lsp.CompletionList:
        """Provide completion items."""
        items = []

        # Add keywords
        for kw in VAX_PASCAL_KEYWORDS:
            items.append(
                lsp.CompletionItem(
                    label=kw,
                    kind=lsp.CompletionItemKind.Keyword,
                )
            )

        # Add builtins
        for bi in VAX_PASCAL_BUILTINS:
            items.append(
                lsp.CompletionItem(
                    label=bi,
                    kind=lsp.CompletionItemKind.Function,
                    detail="predeclared",
                )
            )

        # Add identifiers from the current document
        uri = params.text_document.uri
        tree = self.trees.get(uri)
        if tree:
            seen = set()
            self._collect_identifiers(tree.root_node, seen)
            for ident in sorted(seen):
                if ident.upper() not in {k.upper() for k in VAX_PASCAL_KEYWORDS}:
                    items.append(
                        lsp.CompletionItem(
                            label=ident,
                            kind=lsp.CompletionItemKind.Variable,
                        )
                    )

        return lsp.CompletionList(is_incomplete=False, items=items)

    def _collect_identifiers(self, node, seen: set):
        """Collect all identifiers from the parse tree."""
        if node.type == "identifier" and node.text:
            seen.add(node.text.decode("utf-8"))
        for child in node.children:
            self._collect_identifiers(child, seen)

    def _get_hover(self, params: lsp.HoverParams) -> Optional[lsp.Hover]:
        """Provide hover information."""
        uri = params.text_document.uri
        tree = self.trees.get(uri)
        text = self.source.get(uri, "")
        if not tree or not text:
            return None

        line = params.position.line
        col = params.position.character
        node = tree.root_node.descendant_for_point_range(
            (line, col), (line, col + 1)
        )
        if not node or not node.text:
            return None

        word = node.text.decode("utf-8")

        # Check if it's a keyword
        if word.upper() in VAX_PASCAL_KEYWORDS:
            return lsp.Hover(
                contents=lsp.MarkupContent(
                    kind=lsp.MarkupKind.Markdown,
                    value=f"**Keyword** `{word.upper()}`",
                ),
            )

        # Check if it's a builtin
        if word.upper() in VAX_PASCAL_BUILTINS:
            return lsp.Hover(
                contents=lsp.MarkupContent(
                    kind=lsp.MarkupKind.Markdown,
                    value=f"**Predeclared** `{word.upper()}`",
                ),
            )

        # Show the node type for identifiers
        parent = node.parent
        parent_type = parent.type if parent else "unknown"
        return lsp.Hover(
            contents=lsp.MarkupContent(
                kind=lsp.MarkupKind.Markdown,
                value=f"`{word}` — {parent_type}",
            ),
        )

    def _get_definition(
        self, params: lsp.DefinitionParams
    ) -> Optional[lsp.Location]:
        """Go to definition for identifiers."""
        uri = params.text_document.uri
        tree = self.trees.get(uri)
        if not tree:
            return None

        line = params.position.line
        col = params.position.character
        node = tree.root_node.descendant_for_point_range(
            (line, col), (line, col + 1)
        )
        if not node or node.type != "identifier" or not node.text:
            return None

        target_name = node.text.decode("utf-8").upper()

        # Search for declaration of this identifier
        location = self._find_declaration(tree.root_node, target_name, uri)
        return location

    def _find_declaration(
        self, node, target_name: str, uri: str
    ) -> Optional[lsp.Location]:
        """Find where an identifier is declared."""
        # Check declaration contexts
        if node.type in (
            "program",
            "module",
            "procedure_heading",
            "function_heading",
            "type_definition",
            "const_definition",
            "var_declaration",
        ):
            for child in node.children:
                if child.type == "identifier" and child.text:
                    name = child.text.decode("utf-8").upper()
                    if name == target_name:
                        return lsp.Location(
                            uri=uri,
                            range=lsp.Range(
                                start=lsp.Position(
                                    line=child.start_point[0],
                                    character=child.start_point[1],
                                ),
                                end=lsp.Position(
                                    line=child.end_point[0],
                                    character=child.end_point[1],
                                ),
                            ),
                        )

        for child in node.children:
            result = self._find_declaration(child, target_name, uri)
            if result:
                return result
        return None

    def _get_references(
        self, params: lsp.ReferenceParams
    ) -> list[lsp.Location]:
        """Find all references of the identifier under the cursor."""
        uri = params.text_document.uri
        tree = self.trees.get(uri)
        if not tree:
            return []

        line = params.position.line
        col = params.position.character
        node = tree.root_node.descendant_for_point_range(
            (line, col), (line, col + 1)
        )
        if not node or node.type != "identifier" or not node.text:
            return []

        target_name = node.text.decode("utf-8").upper()
        locations: list[lsp.Location] = []
        self._collect_references(tree.root_node, target_name, uri, locations)
        return locations

    def _collect_references(
        self, node, target_name: str, uri: str, locations: list
    ):
        """Recursively collect all identifier nodes matching target_name."""
        if node.type == "identifier" and node.text:
            if node.text.decode("utf-8").upper() == target_name:
                locations.append(
                    lsp.Location(
                        uri=uri,
                        range=_node_range(node),
                    )
                )
        for child in node.children:
            self._collect_references(child, target_name, uri, locations)

    def _get_document_symbols(
        self, params: lsp.DocumentSymbolParams
    ) -> list[lsp.DocumentSymbol]:
        """Provide document symbols (outline)."""
        uri = params.text_document.uri
        tree = self.trees.get(uri)
        if not tree:
            return []

        symbols = []
        self._collect_symbols(tree.root_node, symbols)
        return symbols

    def _collect_symbols(self, node, symbols: list):
        """Recursively collect document symbols."""
        if node.type == "program":
            sym = self._make_symbol(node, lsp.SymbolKind.Module, "name")
            if sym:
                children = []
                self._collect_child_symbols(node, children)
                sym.children = children
                symbols.append(sym)
                return

        elif node.type == "module":
            sym = self._make_symbol(node, lsp.SymbolKind.Module, "name")
            if sym:
                children = []
                self._collect_child_symbols(node, children)
                sym.children = children
                symbols.append(sym)
                return

        elif node.type == "procedure_declaration":
            heading = None
            for child in node.children:
                if child.type == "procedure_heading":
                    heading = child
                    break
            if heading:
                sym = self._make_symbol(
                    heading, lsp.SymbolKind.Function, "name", node
                )
                if sym:
                    symbols.append(sym)
                    return

        elif node.type == "function_declaration":
            heading = None
            for child in node.children:
                if child.type == "function_heading":
                    heading = child
                    break
            if heading:
                sym = self._make_symbol(
                    heading, lsp.SymbolKind.Function, "name", node
                )
                if sym:
                    symbols.append(sym)
                    return

        elif node.type == "type_definition":
            sym = self._make_symbol_from_first_ident(
                node, lsp.SymbolKind.Class
            )
            if sym:
                symbols.append(sym)
                return

        elif node.type == "const_definition":
            sym = self._make_symbol_from_first_ident(
                node, lsp.SymbolKind.Constant
            )
            if sym:
                symbols.append(sym)
                return

        elif node.type == "var_declaration":
            for child in node.children:
                if child.type == "identifier" and child.text:
                    name = child.text.decode("utf-8")
                    sym = lsp.DocumentSymbol(
                        name=name,
                        kind=lsp.SymbolKind.Variable,
                        range=_node_range(node),
                        selection_range=_node_range(child),
                    )
                    symbols.append(sym)
            return

        for child in node.children:
            self._collect_symbols(child, symbols)

    def _collect_child_symbols(self, node, symbols: list):
        """Collect symbols from child nodes."""
        for child in node.children:
            self._collect_symbols(child, symbols)

    def _make_symbol(
        self,
        node,
        kind: lsp.SymbolKind,
        field_name: str,
        range_node=None,
    ) -> Optional[lsp.DocumentSymbol]:
        """Create a DocumentSymbol from a node with a named field."""
        name_node = node.child_by_field_name(field_name)
        if not name_node or not name_node.text:
            return None
        name = name_node.text.decode("utf-8")
        rn = range_node or node
        return lsp.DocumentSymbol(
            name=name,
            kind=kind,
            range=_node_range(rn),
            selection_range=_node_range(name_node),
        )

    def _make_symbol_from_first_ident(
        self, node, kind: lsp.SymbolKind
    ) -> Optional[lsp.DocumentSymbol]:
        """Create a DocumentSymbol using the first identifier child."""
        for child in node.children:
            if child.type == "identifier" and child.text:
                name = child.text.decode("utf-8")
                return lsp.DocumentSymbol(
                    name=name,
                    kind=kind,
                    range=_node_range(node),
                    selection_range=_node_range(child),
                )
        return None


def _node_range(node) -> lsp.Range:
    """Convert tree-sitter node positions to LSP Range."""
    return lsp.Range(
        start=lsp.Position(
            line=node.start_point[0], character=node.start_point[1]
        ),
        end=lsp.Position(
            line=node.end_point[0], character=node.end_point[1]
        ),
    )


def main():
    """Entry point for the language server."""
    logging.basicConfig(level=logging.INFO)
    server = VaxPascalLanguageServer()
    server.start_io()


if __name__ == "__main__":
    main()
