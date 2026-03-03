# VAX Pascal 4.0: Tree-Sitter Grammar + LSP Server

A [tree-sitter](https://tree-sitter.github.io/) grammar and Language Server Protocol (LSP) implementation for **VAX Pascal 4.0**, based on the DEC VAX Pascal Reference Manual (AA-L369D-TE).

This entire project was vibe-coded with [Claude Code](https://claude.ai/claude-code).

## Repository Structure

```
├── grammar.js                   # Tree-sitter grammar definition
├── queries/
│   └── highlights.scm           # Syntax highlighting queries
├── src/                         # Generated parser (C source)
├── test/
│   └── corpus/                  # Grammar test corpus (56 tests)
│       ├── programs.txt         # Program structure
│       ├── modules.txt          # MODULE declarations
│       ├── declarations.txt     # CONST, TYPE, VAR, LABEL, VALUE sections
│       ├── statements.txt       # All statement types
│       ├── expressions.txt      # Operators, precedence, constructors
│       ├── procedures.txt       # Procedure/function declarations
│       ├── types.txt            # All type definitions
│       ├── attributes.txt       # Attribute lists
│       ├── directives.txt       # %INCLUDE, %DICTIONARY, etc.
│       └── literals.txt         # Integer notations, reals, strings, comments
│
├── lsp/                         # LSP server (Poetry project)
│   ├── vax_pascal_lsp/          # Python package
│   │   ├── server.py            # pygls LSP server (all handlers)
│   │   └── parser.py            # Tree-sitter parsing wrapper
│   └── pyproject.toml           # Poetry configuration
```

## Tree-Sitter Grammar

The grammar in `grammar.js` covers the full VAX Pascal 4.0 language:

- **Programs & Modules** — `PROGRAM`, `MODULE` with `TO BEGIN DO` / `TO END DO` sections
- **Declarations** — `LABEL`, `CONST` (typed and untyped), `TYPE`, `VAR`, `VALUE`
- **Statements** — assignment, `IF/THEN/ELSE`, `CASE/OTHERWISE`, `WHILE/DO`, `REPEAT/UNTIL`, `FOR/TO/DOWNTO/IN`, `WITH`, `GOTO`, compound (`BEGIN/END`)
- **Expressions** — full precedence hierarchy with `**` (exponentiation), `AND_THEN`/`OR_ELSE` (short-circuit), `::` (type cast), `DIV`/`REM`/`MOD`, `IN` (set membership)
- **Types** — enumeration, subrange, pointer (`^`), `ARRAY`, `RECORD` (with variant `CASE`), `SET`, `FILE`, `VARYING OF CHAR`, `STRING`, `PACKED`, discriminated schema types
- **Routines** — `PROCEDURE`/`FUNCTION` with value, `VAR`, and routine parameters; conformant arrays; mechanism specifiers (`%REF`, `%IMMED`, `%DESCR`, `%STDESCR`); `FORWARD`/`EXTERN`/`EXTERNAL`/`FORTRAN` directives
- **Attributes** — `[ALIGNED(n)]`, `[GLOBAL]`, `[VOLATILE]`, etc.
- **Directives** — `%INCLUDE`, `%DICTIONARY`, `%TITLE`, `%SUBTITLE`
- **Literals** — decimal, base-N (`2#10011`), radix (`%B'...'`, `%O'...'`, `%X'...'`), reals (with `E`/`D`/`Q` exponents), strings (with doubled quotes)
- **Comments** — `{ ... }` and `(* ... *)`

### Recognized File Types

`.pas`, `.p`

## LSP Server

The LSP server in `lsp/` provides IDE features powered by the tree-sitter parse tree:

| Feature | Description |
|---|---|
| **Diagnostics** | Real-time syntax error detection from tree-sitter ERROR/MISSING nodes |
| **Document Symbols** | Outline of programs, modules, procedures, functions, types, constants, variables |
| **Go to Definition** | Jump to declaration of an identifier within the file |
| **Hover** | Information about keywords, predeclared identifiers, and node context |
| **Completion** | VAX Pascal keywords, 60+ predeclared identifiers, and document-local names |

### Prerequisites

- Python 3.10+
- [Poetry](https://python-poetry.org/) 2.x
- A C compiler (`cc` / `gcc` / `clang`) — used to build the tree-sitter parser shared library on first run

### Installation

```bash
cd lsp
poetry install
```

This installs the `vax-pascal-lsp` command and the `vax_pascal_lsp` Python package into a Poetry-managed virtualenv. Dependencies (`pygls`, `tree-sitter`) are resolved automatically.

On first use, the server compiles `src/parser.c` into a shared library. This happens once and takes a few seconds.

### Running the Server

```bash
# Via module
poetry run python -m vax_pascal_lsp

# Or via the installed entry point
poetry run vax-pascal-lsp
```

The server communicates over **STDIO** using the Language Server Protocol.

### Running the Grammar Tests

```bash
# From the project root
tree-sitter test
```

## License

This project is licensed under the MIT License. See [LICENSE.md](LICENSE.md) for details.
