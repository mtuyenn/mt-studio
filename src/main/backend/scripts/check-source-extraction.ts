import assert from 'node:assert/strict';
import {extractWebpage} from '../src/services/ingest';
const html='<title>Source heading</title><main><h2>Other news</h2><article><h1>Actual article</h1><p>Applicable only if registered.</p><table><tr><td>15%</td><td>Not 5%</td></tr></table><aside>Related advertisements</aside></article><p>Subscribe now</p></main>';
const article=extractWebpage(html);
assert.match(article.text,/Actual article/);assert.match(article.text,/only if registered/);assert.match(article.text,/15%/);assert.match(article.text,/Not 5%/);
assert.doesNotMatch(article.text,/Other news|Subscribe|advertisements/);
assert.match(extractWebpage('<body><p>Plain article with no semantic container</p></body>').text,/Plain article/);
assert.equal(extractWebpage('<meta property="og:image" content="/image.png"><main>Source</main>').featured,'/image.png');
console.log('PASS semantic article extraction retains qualifiers and table values, excludes surrounding navigation, and falls back to plain documents.');
