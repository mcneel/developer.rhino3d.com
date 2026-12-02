# rhino3d.com-theme
The shared Hugo theme for rhino3d.com sites

**WARNING**: This theme is manually synced and NOT included as a submodule in the [rhino3d.com repository](https://github.com/mcneel/rhino3d.com) as this causes problems with contributors who are not familiar with submodules.  For simplicty's sake, the contents of this rhino3d.com-theme repo are updated manually.  Development of this theme goes on in [the rhino3d.com repository](https://github.com/mcneel/rhino3d.com).

## Features that only one site has

The theme is copied to all sites (`script/theme-sync.py`), and developer.rhino3d.com is public. Do not put a feature in the theme if only one site uses it, for example accounts or sales. The chat widget (`partials/snapengage.html`) stays in the theme, because bongo uses it. Put it in the site's own `layouts/`, `assets/` and `i18n/` folders (WWW-3933).

The theme has empty hooks for these features. To use a hook, add a file with the same path to the site. The site's file replaces the theme's file.

| Hook | Use |
|---|---|
| `layouts/partials/site-scripts.html` | Scripts. Called at the end of `partials/js-scripts.html`. |
| `assets/scss/_site/_page.scss` | Page styles. Imported by `_page/_index.scss`. |
| `assets/scss/_site/_shortcodes.scss` | Shortcode styles. Imported by `style.scss` after `_shortcodes/_term`. |
| `assets/scss/_site/_shortcodes-after-button.scss` | Shortcode styles that come after `_shortcodes/_button`. |
| `assets/scss/_site/_shortcodes-after-os-content.scss` | Shortcode styles that come after `_shortcodes/_os-content`. |
