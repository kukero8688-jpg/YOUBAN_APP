import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = resolve(fileURLToPath(new URL('..', import.meta.url)));
const source = join(project, 'dist');
const output = join(project, 'dist-pages');
const basePath = '/YOUBAN_APP';

rmSync(output, { recursive: true, force: true });
cpSync(source, output, { recursive: true });

function findRoutes(directory, relativePath = '') {
  const entries = readdirSync(directory);
  const routes = entries.includes('index.html') ? [relativePath ? `/${relativePath}` : ''] : [];
  for (const entry of entries) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      routes.push(...findRoutes(path, relativePath ? `${relativePath}/${entry}` : entry));
    }
  }
  return routes.sort((a, b) => b.length - a.length);
}

const routes = findRoutes(output).filter(Boolean);

function preserveRouterTable(text, callback) {
  const routerTables = [];
  const pattern = /([0-9a-f]+:T[0-9a-f]+,window\.__routers__=.*?)(?=\\n|\n|$)/gs;
  const protectedText = text.replace(pattern, (match) => {
    const marker = `__YOUBAN_ROUTER_TABLE_${routerTables.length}__`;
    routerTables.push([marker, match]);
    return marker;
  });
  let result = callback(protectedText);
  for (const [marker, routerTable] of routerTables) {
    result = result.replace(marker, routerTable);
  }
  return result;
}

function rewrite(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      rewrite(path);
      continue;
    }

    if (!/\.(?:css|html|js|txt)$/.test(entry)) continue;
    let prefixed = readFileSync(path, 'utf8').replaceAll('/_next/', `${basePath}/_next/`);
    prefixed = preserveRouterTable(prefixed, (text) => {
      for (const route of routes) {
        for (const quote of ['"', "'", '`']) {
          text = text.replaceAll(`${quote}${route}`, `${quote}${basePath}${route}`);
        }
      }
      return text
        .replaceAll('"/favicon.ico"', `"/YOUBAN_APP/favicon.ico"`)
        .replaceAll("'/favicon.ico'", `'/YOUBAN_APP/favicon.ico'`)
        .replaceAll('`/favicon.ico`', '`/YOUBAN_APP/favicon.ico`')
        .replaceAll('href="/"', `href="${basePath}/"`)
        .replaceAll("href='/'", `href='${basePath}/'`)
        .replaceAll('href=`/`', `href=\`${basePath}/\``)
        .replaceAll('src="/"', `src="${basePath}/"`)
        .replaceAll("src='/'", `src='${basePath}/'`)
        .replaceAll('src=`/`', `src=\`${basePath}/\``)
        .replace(/((?:href|src)\s*[:=]\s*["'`])\/(?!\/|YOUBAN_APP(?:\/|["'`]))/g, `$1${basePath}/`)
        .replace(/url\((\/)(?!\/|YOUBAN_APP\/)/g, `url(${basePath}$1`);
    });
    writeFileSync(path, prefixed);
  }
}

mkdirSync(output, { recursive: true });
rewrite(output);
console.log(`Prepared GitHub Pages site at ${output}${basePath}/`);
