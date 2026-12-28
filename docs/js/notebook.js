(() => {
    const controls = document.querySelectorAll('[data-mode]');
    const setTheme = (theme) => {
        document.documentElement.dataset.theme = theme;
        controls.forEach((button) =>
            button.setAttribute('aria-pressed', button.dataset.mode === theme),
        );
        for (const mode of ['light', 'dark']) {
            document.getElementById('code-' + mode).disabled = mode !== theme;
        }
    };
    setTheme(document.documentElement.dataset.theme);
    controls.forEach((button) =>
        button.addEventListener('click', () => {
            chosenTheme = button.dataset.mode;
            setTheme(chosenTheme);
            try {
                localStorage.setItem('m8e-notebook-mode', chosenTheme);
            } catch {}
        }),
    );
    systemTheme.addEventListener('change', (event) => {
        if (!chosenTheme) setTheme(event.matches ? 'dark' : 'light');
    });

    const toggle = document.getElementById('summary-action');
    if (toggle) {
        const summary = document.getElementById('summary-content');
        const full = summary.textContent;
        function expand(open) {
            summary.textContent = open ? full : summary.dataset.preview;
            toggle.textContent = open ? 'Less' : 'More';
            toggle.setAttribute('aria-expanded', open);
        }
        expand(false);
        toggle.hidden = false;
        toggle.addEventListener('click', () =>
            expand(toggle.getAttribute('aria-expanded') !== 'true'),
        );
    }

    const copy = document.getElementById('post-link');
    copy?.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(copy.dataset.link);
            copy.textContent = 'Copied!';
            setTimeout(() => (copy.textContent = 'Copy link'), 1500);
        } catch {
            window.prompt('Copy this short link', copy.dataset.link);
        }
    });

    document.querySelectorAll('.prose a[href]').forEach((link) => {
        if (link.origin === location.origin) {
            link.rel = 'follow';
        } else {
            link.target = '_blank';
            link.rel = 'nofollow noopener';
        }
    });
    document.querySelectorAll('.prose blockquote').forEach((quote) => {
        if (quote.children.length < 2) return;
        quote.replaceWith(
            ...Array.from(quote.children, (child) => {
                const block = document.createElement('blockquote');
                block.append(child);
                return block;
            }),
        );
    });
    // GitHub attachment links can expire. Keep the original link available.
    document.querySelectorAll('.preview img, .meta img, .prose img').forEach((image) => {
        function unavailable() {
            if (!image.closest('.prose') || image.closest('a')) {
                image.replaceWith(image.alt || '');
                return;
            }
            const link = document.createElement('a');
            link.href = image.src;
            link.textContent = image.alt || 'View image';
            link.target = '_blank';
            link.rel = 'nofollow noopener';
            image.replaceWith(link);
        }
        if (image.complete && !image.naturalWidth) unavailable();
        else image.addEventListener('error', unavailable, { once: true });
    });
    window.hljs?.highlightAll();
})();
