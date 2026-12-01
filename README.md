# Pack

Pack is a phone-first packing checklist at [pack.junyahonda.com](https://pack.junyahonda.com).
Start with a trip template, customize the items, check them off, and save named lists on your device. No account or server is needed.

Use **Save as code** to copy a packing code or share link. On another device, open the link or paste the code under **Enter a code**. The code contains a snapshot, not a live reference; after editing, save as code again to share the updated list. Anyone who has the code or link can read the snapshot.

## Development

Requires Node.js 22 or newer. There are no package dependencies.

```sh
npm test
npm run build
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [localhost:8000](http://localhost:8000). The production artifact is `dist/`; GitHub Actions publishes it via GitHub Pages when changes land on `main`.
