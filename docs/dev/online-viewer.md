# The online viewer (#652)

File > Export > Web page writes a self-contained folder (`model.js` next to the viewer). **Model file only (for the online
viewer)** writes just the model as one `.json` file instead: the same data `model.js` carries, as plain JSON, with a
`format` number (`PAGE_FORMAT`, `core/src/webexport.rs` `FORMAT`). A hosted viewer shows it from a link or a local file.
The folder export is unchanged and works offline with no dependence on the site.

## Link format

```
https://trysketchcraft.com/view/#src=https://my-bucket.s3.amazonaws.com/townhouse.json
```

- `#src=` (the part after `#` is never sent to a server) holds the model's address, as is or percent-encoded.
- https only, port 443, no user name or password in it. The host must be a public one: localhost, `*.localhost`, loopback,
  private-network and link-local addresses (IPv4 and IPv6, in any of the number forms a link can use), names with no dot and
  `.local`/`.internal`/`.lan`-style names are refused before anything is fetched.
- `&embed=1` after the link (`#src=<link>&embed=1`) is for putting the viewer in an iframe on a page of ours (the Warehouse's 3D
  preview): less chrome (the source line moves to a small strip along the bottom, no "another model" or file picker, no credit
  link) and nothing else. It changes no check: the link, the fetch and the model are guarded the same way.
- A local file is read in the browser (drag it onto the page, or **Choose a model file**) and never uploaded.

## The host must allow cross-site reads (CORS)

The viewer fetches the file from another origin, so the host has to answer with `Access-Control-Allow-Origin`.

- **GitHub raw** (`https://raw.githubusercontent.com/<user>/<repo>/<branch>/townhouse.json`) does, as it is.
- **Amazon S3**: bucket > Permissions > Cross-origin resource sharing (CORS):

  ```json
  [{ "AllowedMethods": ["GET"], "AllowedOrigins": ["*"], "AllowedHeaders": [], "MaxAgeSeconds": 3600 }]
  ```

- **Cloudflare R2**: bucket > Settings > CORS policy:

  ```json
  [{ "AllowedOrigins": ["*"], "AllowedMethods": ["GET"], "MaxAgeSeconds": 3600 }]
  ```

  (`"*"` is fine for a public model; to allow only the viewer use `"https://trysketchcraft.com"`.)
- Netlify, Cloudflare Pages and similar: add a `_headers` file with `/*.json` and `Access-Control-Allow-Origin: *`.

The file is public to anyone with the link. The viewer does not send cookies, credentials or a referrer.

## Building the shell

```
cd app && npm run build:viewer        # app/dist-viewer/: index.html, shell.js, viewer.css
node tools/web/build-viewer.mjs --out /path/to/site/view --lang de     # elsewhere, in another language
```

A static folder for `trysketchcraft.com/view/`; no engine, no Rust. The page is the exported page's own template
(`src/viewer/page.html`) with the shell's chrome (`shell.html`) added, a CSP of `script-src 'self'; connect-src https:`, and
its words filled in at build time from the app's catalogs. Browser test: `tools/ui-tests/online-viewer.mjs`.

## What the viewer guards

Someone else's model is shown under our domain, so the shell treats the link and the file as untrusted (`src/viewer/source.ts`).

- The model is data: JSON, read by `readPage` (the same validator the exported page uses). Never a script; a `text/html`,
  JavaScript or XML answer is refused, and the CSP allows no other script.
- The source host is always on screen ("Model from my-bucket.s3.amazonaws.com…"), as text. The model's title never becomes
  the tab's title, and nothing from a model is a link.
- `credentials: "omit"`, `referrerPolicy: "no-referrer"`, `cache: "no-store"`, a 30 s timeout over the whole fetch, a 128 MB
  cap enforced while streaming, and the final URL after redirects must pass the same host check (a redirect down to http,
  or to a private host, is refused).
- Errors tell the person only "can't be opened here", "unknown format" or "couldn't be loaded".
- **Limits:** the browser sees names, not addresses, so DNS rebinding (a public name that later answers with a private
  address) cannot be fully stopped client-side. The browser's Private Network Access / Local Network Access checks
  (public page to private address) are a second wall. A public name such as `127.0.0.1.nip.io` passes the name check for
  the same reason.
