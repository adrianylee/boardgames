// index.html loads the app through party-embed.js, which names the entry in data-app where Vite does not look.
// This hands Vite an ordinary module script to bundle, then points data-app at what it built. The embed tag stays in
// <body>, where party-embed.js appends the app script, and so runs first and can redeem a lobby ticket.
const EMBED = /<script src="\/party-embed\.js" data-app="([^"]+)"((?:\s+[\w-]+(?:="[^"]*")?)*)\s*><\/script>/;
const SLOT = '<!--party-embed-->';

export function partyEmbed() {
  let entry, attributes;
  return [{
    name: 'party-embed:entry',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const tag = EMBED.exec(html);
        if (!tag) throw new Error('index.html must load the app with <script src="/party-embed.js" data-app="…">.');
        [, entry, attributes] = tag;
        return html.replace(EMBED, `<script type="module" src="${entry}"></script>${SLOT}`);
      },
    },
  }, {
    name: 'party-embed:tag',
    transformIndexHtml: {
      order: 'post',
      handler(html, { chunk }) {
        // The dev server serves the entry as written, sometimes with a cache-busting query; a build names its chunk.
        const app = chunk ? `/${chunk.fileName}` : entry;
        const built = html.match(/<script\b[^>]*><\/script>/g)?.find(tag => tag.includes('type="module"') && tag.includes(`src="${app}`));
        if (!built || !html.includes(SLOT)) throw new Error(`party-embed: could not find the app script ${app} in the page.`);
        const src = /src="([^"]+)"/.exec(built)[1];
        return html.replace(built, '').replace(SLOT, `<script src="/party-embed.js" data-app="${src}"${attributes}></script>`);
      },
    },
  }];
}
