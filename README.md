# IAT334---sewer-rats

Plain HTML/CSS/JS. No build step: open `profile.html` in a browser.

## Structure

```
profile.html        Profile page: Draft / Posts / Keyrings / Favourites tabs
post.html           Forum post page (post.html?id=...)
css/styles.css      Shared tokens, side nav, post cards, icon sets
css/profile.css     Profile page
css/post.css        Post page
js/routes.js        All page links in one place (update teammate routes here)
js/data.js          Mock data + localStorage store (favourites, likes, comments)
js/components.js    Side nav + post card, shared by every page
js/profile.js       Profile tab logic
js/post.js          Post page logic (likes, favourite, carousel, comments)
assets/icons, assets/images
```

## Connecting teammate pages

Draft and Keyring pages are built separately. Their links come from `js/routes.js`:

| Click                          | Goes to                    |
| ------------------------------ | -------------------------- |
| Side nav "Draft"               | `ROUTES.drafts`            |
| A card in the **Draft** tab    | `ROUTES.draft(id)`         |
| A card in the **Keyrings** tab | `ROUTES.keyring(id)`       |

Change those paths when merging and every link updates.

## Adding the side nav to a new page

```html
<aside id="sidenav" data-active="home"></aside>  <!-- home | drafts | explore | profile -->
<script src="js/routes.js"></script>
<script src="js/data.js"></script>
<script src="js/components.js"></script>
```
