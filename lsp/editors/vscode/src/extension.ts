import * as path from "path";
import { ExtensionContext, workspace } from "vscode";
import {
  LanguageClient,
  LanguageClientOptions,
  ServerOptions,
} from "vscode-languageclient/node";

let client: LanguageClient | undefined;

export function activate(context: ExtensionContext) {
  const pythonPath = workspace
    .getConfiguration("vaxPascal")
    .get<string>("server.pythonPath", "python3");

  // CWD is the lsp/ directory so Poetry's venv is found
  const lspDir = path.resolve(context.extensionPath, "..", "..");

  const serverOptions: ServerOptions = {
    command: "poetry",
    args: ["run", pythonPath, "-m", "vax_pascal_lsp"],
    options: { cwd: lspDir },
  };

  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "vax-pascal" }],
    synchronize: {
      fileEvents: workspace.createFileSystemWatcher("**/*.{pas,p}"),
    },
  };

  client = new LanguageClient(
    "vaxPascalLanguageServer",
    "VAX Pascal Language Server",
    serverOptions,
    clientOptions
  );

  client.start();
}

export function deactivate(): Thenable<void> | undefined {
  return client?.stop();
}
