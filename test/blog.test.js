import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BlogPosts } from '../src/services/blog-posts.js';
import { Renderer } from '../src/services/renderer.js';
import { Config } from '../src/services/config.js';

const config = new Config('config.sample.yml');
const issue = (id, day = 1) => ({
    id, title: 'Hello & goodbye [a "quote" </script><script>bad()</script>]',
    author_association: 'OWNER', user: {login:'ARTM2000'}, labels: [],
    body: '**safe** <script>bad()</script> <img src="x" onerror="bad()">',
    created_at:'2020-01-01', closed_at: new Date(Date.UTC(2024, 0, day)).toISOString()
});
test('pagination follows raw pages and orders by publication date', async () => {
    const pages = [[issue(1), {...issue(2), pull_request:{}},
        ...Array(28).fill({...issue(3), title:'[Archived] old'})],
        [{...issue(4,2), body:null}, {...issue(5),author_association:'NONE'}]];
    const blog = new BlogPosts(config, async url => Response.json(pages[new URL(url).searchParams.get('page')-1]));
    assert.deepEqual((await blog.getAllPosts()).map(p=>p.id),[4,1]);
});
test('build sanitizes content, generates discovery files and retains paths across unpublishing', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(),'blog-'));
    t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
    const read = file => fs.readFileSync(path.join(root,'docs',file),'utf8');
    const build = items => new Renderer(new BlogPosts(config, async()=>Response.json(items)),config,root).build();
    await build([issue(1)]);
    const url = JSON.parse(read('data.json')).posts[0].url;
    const html = read(new URL(url).pathname);
    assert.match(html, /<strong>safe<\/strong>/);
    assert.doesNotMatch(html,/<script>bad\(\)|onerror=/);
    assert.ok(html.includes('rel="canonical"'));
    assert.equal(JSON.parse(html.match(/application\/ld\+json">([^<]+)/)[1]).url,url);
    assert.ok(read('sitemap.xml').includes(url));
    assert.ok(read('feed.xml').includes('Hello &amp; goodbye'));
    await build([]);
    assert.deepEqual(fs.readdirSync(path.join(root,'docs/blog')),[]);
    assert.ok(!read('feed.xml').includes(url));
    await build([{...issue(1), title:'New title'}]);
    assert.equal(JSON.parse(read('data.json')).posts[0].url,url);
});

test('a failed request leaves published files intact', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blog-'));
    t.after(() => fs.rmSync(root, {recursive:true, force:true}));
    const file = path.join(root, 'docs/blog/1-old.html');
    fs.mkdirSync(path.dirname(file), {recursive:true});
    fs.writeFileSync(file, 'existing article');
    const blog = new BlogPosts(config, async () => new Response(null, {status:503}));
    await assert.rejects(new Renderer(blog, config, root).build(), /503/);
    assert.equal(fs.readFileSync(file, 'utf8'), 'existing article');
});

test('cleanup keeps assets, domain and permalink history', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blog-'));
    t.after(() => fs.rmSync(root, {recursive:true, force:true}));
    fs.mkdirSync(path.join(root, 'scripts'));
    const script = path.join(root, 'scripts/cleanweb.bash');
    fs.copyFileSync('scripts/cleanweb.bash', script);
    await new Renderer(new BlogPosts(config, async () => Response.json([issue(1)])), config, root).build();
    const docs = path.join(root, 'docs');
    for (const file of ['CNAME','style.css']) fs.writeFileSync(path.join(docs,file), 'keep');
    const {execFileSync} = await import('node:child_process');
    execFileSync('bash', [script], {cwd:root});
    assert.deepEqual(fs.readdirSync(docs).sort(), ['CNAME','blog','l','style.css']);
    for (const dir of ['blog','l']) assert.deepEqual(fs.readdirSync(path.join(docs,dir)), []);
    assert.ok(fs.existsSync(path.join(root,'permalinks.json')));
});

test('issue requests use the runtime GitHub token', async t => {
    const previous = process.env.GITHUB_TOKEN;
    t.after(() => {
        if (previous === undefined) delete process.env.GITHUB_TOKEN;
        else process.env.GITHUB_TOKEN = previous;
    });
    process.env.GITHUB_TOKEN = 'test-token';
    await new BlogPosts(config, async (_url, {headers}) => {
        assert.equal(headers.authorization, 'Bearer test-token');
        return Response.json([]);
    }).getAllPosts();
});

test('Markdown keeps published heading IDs and GitHub formatting', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blog-'));
    t.after(() => fs.rmSync(root, {recursive:true, force:true}));
    const body = [
        '## What is SaaS?', '## What is SaaS?', '- [x] done :rocket:',
        '| A | B |\n|---|---|\n| 1 | 2 |', '```js\nconst x = 1;\n```',
    ].join('\n\n');
    const blog = new BlogPosts(config, async () => Response.json([{...issue(1), body}]));
    await new Renderer(blog, config, root).build();
    const html = fs.readFileSync(path.join(root, 'docs/blog/1-hello-goodbye.html'), 'utf8');
    assert.match(html, /<h2 id="whatissaas">/);
    assert.match(html, /<h2 id="whatissaas-1">/);
    assert.match(html, /<input [^>]*checked/);
    assert.ok(html.includes('🚀') && html.includes('<table>'));
    assert.match(html, /<code class="language-js">/);
});

test('notebook pages retain discovery, preview, sharing and navigation features', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blog-'));
    t.after(() => fs.rmSync(root, {recursive:true, force:true}));
    const items = Array.from({length: 7}, (_, i) => ({
        ...issue(i + 1, i + 1),
        title: 'Article ' + (i + 1) + ' [' + 'summary '.repeat(34) + ']',
        body: '![Cover](https://example.org/cover.png)\n\n## Section',
        labels: [{id: 5, name: 'engineering', color: 'ffaa00'}],
    }));
    const blog = new BlogPosts(config, async () => Response.json(items));
    await new Renderer(blog, config, root).build();
    const read = file => fs.readFileSync(path.join(root, 'docs', file), 'utf8');
    const home = read('index.html');
    const post = read('blog/6-article-6.html');
    const missing = read('404.html');
    for (const html of [home, post, missing]) {
        assert.match(html, /class="brand"[^>]*>.*My Personal Blog<\/a>/s);
        for (const part of ['data-mode="light"', 'data-mode="dark"', 'prefers-color-scheme',
            'application/rss+xml', 'site.webmanifest', 'googletagmanager.com', 'github.com/ARTM2000',
            'linkedin.com/in/alirezatanoomandian', '/js/notebook.js']) {
            assert.ok(html.includes(part), part);
        }
    }
    assert.equal(home.match(/class="entry"/g).length, 7);
    assert.equal(missing.match(/class="entry"/g).length, 5);
    assert.ok(missing.includes('noindex,nofollow'));
    for (const part of ['Show previews', 'https://example.org/cover.png', 'engineering', 'Read more', '07 entries']) {
        assert.ok(home.includes(part), part);
    }
    for (const part of ['summary-action','summary-content','linkedin.com/sharing','twitter.com/intent',
        't.me/share','/l/?p=6','Previous Post','Next Post','/js/highlight.min.js','engineering',
        '5-article-5.html','7-article-7.html','BlogPosting']) assert.ok(post.includes(part), part);
    assert.ok(read('l/index.html').includes('6-article-6.html'));
    assert.equal(JSON.parse(read('data.json')).posts.length, 7);
});
