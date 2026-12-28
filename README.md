# BLOG
This is a kind of blog project with power of github issues!

## Building and publishing

Use Node.js 22 or newer. Run `npm ci`, then `npm test` for offline tests.
`npm run build` reads the configured GitHub repository and writes the site
to `docs/`, including `feed.xml` and `sitemap.xml`. Edit templates under
`src/templates/`. The next build replaces generated pages.
`npm run clean` removes generated files and keeps assets and CNAME.

Close an issue as an allowed repository owner to publish it. Reopen it or
prefix the title with `[Archived]` to remove it on the next build. Posts
are ordered by closing date, newest first. Keep `permalinks.json` in version
control even when removing an article. It preserves the first published
filename across title edits, cleanup and republication.

The workflow runs on generator changes pushed to master, local issue events,
manual dispatch and an hourly schedule. Issues in `ARTM2000/b` live outside
this repository, so use **Actions → update-blog → Run workflow** for immediate
sync. Scheduled runs can be delayed. The existing `PAT` Actions secret needs
permission to push generated files to master. Keep credentials out of config.yml.

### Todo:
- [x] Add a well designed for home page as portfolio or something else
- [x] Add author info in post
- [x] Add published date on post and posts list
- [x] Add next and previous button to post
- [x] Create JSON file for using data for search
- [x] Add blog summary 
- [x] Add social media shared buttons
- [ ] Add category page for its posts
- [ ] Add categories touch point on index page
- [ ] Add related posts on single post page
- [ ] Add comments on button load click