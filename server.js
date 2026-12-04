/*
 * Tax2027 Node server.
 *
 * This server only serves files. Every tax calculation runs in the
 * visitor's browser (public/engine.js), and the income log lives in the
 * browser's local storage on the visitor's own device. No income figure,
 * name or Tax ID is ever sent to or stored on this server.
 *
 * The tax rules live in the versioned files rules/2026.json (new law) and
 * rules/2025.json (old law). They are served as-is at /rules/2026.json and
 * /rules/2025.json, and public/rules.js is regenerated from them on every
 * start (see tools/build-rules-js.mjs, wired as the npm prestart script),
 * so the page can never drift from the JSON source of truth.
 */
const path = require("node:path");
const express = require("express");

const app = express();
const root = __dirname;

// The versioned rules JSON, served from the source files.
app.use(
  "/rules",
  express.static(path.join(root, "rules"), { index: false, extensions: ["json"] })
);

// The site itself: pages, styles and client-side scripts.
app.use(express.static(path.join(root, "public")));

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Tax2027 listening on port ${port}`);
});
