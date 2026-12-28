import fs from 'node:fs';
import path from 'node:path';
import ejs from 'ejs';
import MarkdownIt from 'markdown-it';
import { full as emoji } from 'markdown-it-emoji';
import taskLists from 'markdown-it-task-lists';
import sanitize from 'sanitize-html';

const converter = new MarkdownIt({ html: true }).use(emoji, { shortcuts: {} }).use(taskLists);

// Keep existing Showdown fragment links stable, including repeated headings.
converter.core.ruler.push('heading_ids', ({tokens}) => {
    const counts = new Map();
    for (const [index, token] of tokens.entries()) {
        if (token.type !== 'heading_open') continue;
        const id = tokens[index + 1].content.replace(/\W/g, '').toLowerCase();
        const count = counts.get(id) ?? 0;
        token.attrSet('id', count ? id + '-' + count : id);
        counts.set(id, count + 1);
    }
});

function markdown(source) {
    return sanitize(converter.render(source), {
        allowedTags: [...sanitize.defaults.allowedTags, 'img', 'input', 'details', 'summary', 'del'],
        allowedAttributes: {
            ...sanitize.defaults.allowedAttributes,
            code: ['class'], pre: ['class'], li: ['class'],
            input: ['type', 'disabled', 'checked'],
            ...Object.fromEntries(['h1','h2','h3','h4','h5','h6'].map(tag => [tag, ['id']])),
        },
        transformTags: { input: sanitize.simpleTransform('input', {type:'checkbox', disabled:'disabled'}) },
        allowedSchemes: ['https', 'http', 'mailto'],
        allowProtocolRelative: false,
    });
}

function preview(text, limit) {
    const words = text.split(/\s+/);
    return words.length > limit ? words.slice(0, limit).join(' ') + ' ...' : text;
}

function filename(post, links) {
    const slug = post.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0,120).replace(/^-|-$/g,'');
    const name = links[post.id] ??= post.id + (slug ? '-' + slug : '') + '.html';
    if (!name.startsWith(post.id + '-') && name !== post.id + '.html') throw new Error('Mismatched permalink');
    if (!/^[a-z0-9'-]+\.html$/.test(name)) throw new Error('Invalid permalink');
    return name;
}

function indexData(posts) {
    const categories = new Map();
    const entries = posts.map(({id,title,subTitle,createdAt,publishedAt,url,categories: labels}) => {
        const refs = labels.map(({id}) => ({id}));
        for (const label of labels) {
            if (!categories.has(label.id)) categories.set(label.id, {...label, posts: []});
            categories.get(label.id).posts.push({id, categories: refs});
        }
        return {id,title,subTitle,createdAt,publishedAt,categories: refs,url};
    });
    return {posts: entries, categories: [...categories.values()]};
}

export class Renderer {
    constructor(blog, config, root = path.resolve(import.meta.dirname, '../..')) {
        this.blog = blog;
        this.config = config;
        this.root = root;
    }

    async build() {
        const content = {...this.config.getContent()};
        content.introduction = markdown(content.introduction);
        content.metaImage = new URL(content.metaImage, content.domain).href;
        const manifest = path.join(this.root, 'permalinks.json');
        const links = fs.existsSync(manifest) ? JSON.parse(fs.readFileSync(manifest,'utf8')) : {};
        const posts = (await this.blog.getAllPosts()).map(post => {
            const file = 'blog/' + filename(post, links);
            return {...post, file, url: content.domain + '/' + file};
        });
        const numbered = posts.map((p, i) => ({
            ...p,
            number: String(posts.length - i).padStart(2, '0'),
            displayDate: new Date(p.publishedAt).toLocaleDateString('en-GB', {
                day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
            }),
        }));
        const cards = numbered.map(p => ({
            ...p, excerpt: p.subTitle.split(/(?<=\.)\s/)[0], subTitle: preview(p.subTitle,20),
        }));
        const hidden = {...content, withRobotsIndex: false};
        const files = new Map();
        const render = async (file, template, data) => {
            const source = path.join(import.meta.dirname, '../templates', template + '.ejs');
            files.set(file, await ejs.renderFile(source, {content, posts, ...data}));
        };
        await render('index.html', 'index', {posts: cards});
        await render('404.html', '404', {content: hidden, posts: cards.slice(0,5)});
        for (const [i,p] of numbered.entries()) {
            const subTitlePreview = preview(p.subTitle,30);
            const body = markdown(p.body);
            const minutes = Math.max(1, Math.round(body.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length / 210));
            const image = new URL(p.mainImage || content.metaImage, content.domain).href;
            const schema = {
                '@context':'https://schema.org', '@type':'BlogPosting', headline:p.title,
                url:p.url, image, datePublished:p.publishedAt, author:{'@type':'Person', name:p.user.name},
            };
            await render(p.file, 'post', {
                post: {...p, body, minutes, subTitlePreview},
                content: {...content, pageTitle:p.title, metaTitle:p.title, metaUrl:p.url,
                    metaSubTitle:subTitlePreview, metaImage:image, schema},
                prevPost:posts[i+1], nextPost:posts[i-1],
            });
        }
        const postsMap = Object.fromEntries(posts.map(p => [p.id,p.url]));
        await render('l/index.html','short-link',{content:hidden, postsMap});
        await render('sitemap.xml','sitemap');
        await render('feed.xml','feed');
        files.set('data.json', JSON.stringify(indexData(posts)));

        // Finish fetching and rendering before replacing any published files.
        const docs = path.join(this.root,'docs');
        for (const dir of ['blog','l']) fs.mkdirSync(path.join(docs,dir), {recursive:true});
        for (const [file, text] of files) fs.writeFileSync(path.join(docs,file), text);
        for (const name of fs.readdirSync(path.join(docs,'blog'))) {
            if (name.endsWith('.html') && !files.has('blog/' + name)) fs.unlinkSync(path.join(docs,'blog',name));
        }
        fs.writeFileSync(manifest, JSON.stringify(links,null,2) + '\n');
    }
}
