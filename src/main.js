import { BlogPosts } from './services/blog-posts.js';
import { Config } from './services/config.js';
import { Renderer } from './services/renderer.js';

const config = new Config(import.meta.dirname + '/../config.yml');
await new Renderer(new BlogPosts(config), config).build();
