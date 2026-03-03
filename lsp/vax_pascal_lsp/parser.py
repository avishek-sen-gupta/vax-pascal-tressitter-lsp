"""Tree-sitter parser for VAX Pascal."""

from __future__ import annotations

import ctypes
import platform
import subprocess
import warnings
from pathlib import Path

import tree_sitter

# Path to the grammar project root (one level up from lsp/)
GRAMMAR_DIR = Path(__file__).parent.parent.parent


def _get_lib_name() -> str:
    system = platform.system()
    if system == "Darwin":
        return "vax_pascal.dylib"
    elif system == "Windows":
        return "vax_pascal.dll"
    return "vax_pascal.so"


def _build_grammar_lib() -> Path:
    """Build the tree-sitter grammar shared library."""
    lib_dir = GRAMMAR_DIR / "build"
    lib_dir.mkdir(exist_ok=True)
    lib_path = lib_dir / _get_lib_name()

    src_dir = GRAMMAR_DIR / "src"
    parser_c = src_dir / "parser.c"

    if not parser_c.exists():
        raise FileNotFoundError(
            f"parser.c not found at {parser_c}. "
            "Run 'tree-sitter generate' first."
        )

    # Check if library needs rebuilding
    if lib_path.exists():
        lib_mtime = lib_path.stat().st_mtime
        src_mtime = parser_c.stat().st_mtime
        if lib_mtime > src_mtime:
            return lib_path

    # Compile shared library
    system = platform.system()
    if system == "Windows":
        cmd = [
            "cl", "/nologo", "/LD",
            str(parser_c),
            f"/I{src_dir}",
            f"/Fe{lib_path}",
        ]
    else:
        cmd = [
            "cc", "-shared", "-fPIC",
            "-o", str(lib_path),
            str(parser_c),
            f"-I{src_dir}",
        ]
        if system == "Darwin":
            cmd.extend(["-undefined", "dynamic_lookup"])

    subprocess.run(cmd, check=True, capture_output=True)
    return lib_path


def get_language() -> tree_sitter.Language:
    """Get the VAX Pascal tree-sitter Language object."""
    lib_path = _build_grammar_lib()
    lib = ctypes.cdll.LoadLibrary(str(lib_path))
    func = lib.tree_sitter_vax_pascal
    func.restype = ctypes.c_void_p
    ptr = func()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", DeprecationWarning)
        return tree_sitter.Language(ptr)


def create_parser() -> tree_sitter.Parser:
    """Create a tree-sitter parser configured for VAX Pascal."""
    lang = get_language()
    return tree_sitter.Parser(lang)
