export class BlogPosts {
    constructor(config, request = fetch) {
        this.repo = config.getFullRepoName();
        this.authors = config.getAuthorUsernames();
        this.token = process.env.GITHUB_TOKEN;
        this.request = request;
    }

    async getAllPosts() {
        const headers = { accept: 'application/vnd.github+json' };
        if (this.token) headers.authorization = 'Bearer ' + this.token;
        const posts = [];
        const perPage = 30;
        for (let page = 1; ; page++) {
            const url = new URL('https://api.github.com/repos/' + this.repo + '/issues');
            url.search = new URLSearchParams({ state: 'closed', page, per_page: perPage });
            const response = await this.request(url, { headers, signal: AbortSignal.timeout(15000) });
            if (!response.ok) throw new Error('GitHub issues request failed: ' + response.status);
            const issues = await response.json();
            if (!Array.isArray(issues)) throw new Error('Invalid GitHub response');
            for (const issue of issues) {
                if (issue.pull_request || issue.author_association !== 'OWNER' ||
                    !Object.hasOwn(this.authors, issue.user?.login) ||
                    issue.title.trimStart().startsWith('[Archived]')) continue;
                posts.push(this.format(issue));
            }
            if (issues.length < perPage) break;
        }
        return posts.sort((a,b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || b.id - a.id);
    }

    format(issue) {
        const { id, title, user, labels, created_at, closed_at } = issue;
        const summary = title.match(/\[(.+)\]/);
        const body = issue.body ?? '';
        const image = body.match(/!\[[^\]]*\]\(([^\s)]+)/)?.[1];
        return {
            id, body,
            title: title.replace(summary?.[0] ?? '', '').trim(),
            subTitle: summary?.[1].trim() ?? '',
            mainImage: image && /^(https?:\/\/|\/(?!\/))/i.test(image) ? image : '',
            user: {
                username: user.login, name: this.authors[user.login] || user.login,
                avatar_url: user.avatar_url, page: user.html_url,
            },
            createdAt: created_at, publishedAt: closed_at,
            formattedPublishedAt: new Date(closed_at).toISOString().slice(0,10),
            categories: labels.map(({id,name,color,description}) => ({id,name,color:'#'+color,description})),
        };
    }
}
