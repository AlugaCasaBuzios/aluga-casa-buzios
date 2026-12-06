import {
  mkdir,
  readdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

import QRCode from "qrcode";

const BASE_URL = "https://alugacasabuzios.com.br";

const projectDirectory = process.cwd();
const dataDirectory = path.join(
  projectDirectory,
  "public",
  "hospedar",
  "dados"
);
const outputDirectory = path.join(
  projectDirectory,
  "impressao",
  "qrcodes"
);

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char]
  );
}

function printPageHtml({ codigo, nomeCasa }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>QR code · ${escapeHtml(nomeCasa)}</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fff;font-family:system-ui,sans-serif;text-align:center}
  .card{padding:40px}
  img{width:280px;height:280px}
  h1{font-size:24px;margin:24px 0 8px}
  p{font-size:16px;color:#444;margin:0}
</style>
</head>
<body>
<div class="card">
  <img src="${codigo}.png" alt="QR code do guia da casa">
  <h1>${escapeHtml(nomeCasa)}</h1>
  <p>Aponte a câmera para abrir o guia da casa</p>
</div>
</body>
</html>
`;
}

async function main() {
  await mkdir(outputDirectory, { recursive: true });

  const files = (await readdir(dataDirectory)).filter(
    (name) => name.endsWith(".json")
  );

  if (files.length === 0) {
    console.log(
      "Nenhum arquivo em public/hospedar/dados."
    );
    return;
  }

  for (const file of files) {
    const codigo = file.replace(/\.json$/, "");
    const raw = await readFile(
      path.join(dataDirectory, file),
      "utf8"
    );
    const dados = JSON.parse(raw);
    const nomeCasa = dados?.casa?.nome?.pt ?? codigo;
    const link = `${BASE_URL}/hospedar/${codigo}`;

    await QRCode.toFile(
      path.join(outputDirectory, `${codigo}.png`),
      link,
      { width: 600, margin: 2 }
    );

    await writeFile(
      path.join(outputDirectory, `${codigo}.html`),
      printPageHtml({ codigo, nomeCasa }),
      "utf8"
    );

    console.log(`✓ ${codigo} -> ${link}`);
  }

  console.log(`QR codes gerados em ${outputDirectory}`);
}

main().catch((error) => {
  console.error(
    "Não foi possível gerar os QR codes:",
    error
  );
  process.exitCode = 1;
});
