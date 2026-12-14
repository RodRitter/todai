import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import { remarkOmitComments } from "../src/lib/remark-omit-comments.ts";

const render = (source: string) => renderToStaticMarkup(createElement(ReactMarkdown, { skipHtml: true, remarkPlugins: [remarkOmitComments] }, source));

test("hidden comment blocks do not leave separator lines in the preview", () => {
  const source = "<!-- nx configuration start-->\n<!-- Leave the start & end comments to automatically receive updates. -->\n\n# Instructions\n\nUse tests.\n\n<!-- nx configuration end-->";
  assert.equal(render(source), render("# Instructions\n\nUse tests."));
});

test("comments remain literal inside code", () => {
  const source = "```html\n<!-- Keep this example -->\n```\n\nInline `<!-- literal -->`.";
  const output = render(source);
  assert.match(output, /&lt;!-- Keep this example --&gt;/);
  assert.match(output, /&lt;!-- literal --&gt;/);
});

test("inline comments do not remove surrounding text or paragraph breaks", () => {
  assert.equal(render("Before <!-- hidden -->after.\n\nNext paragraph."), render("Before after.\n\nNext paragraph."));
});
