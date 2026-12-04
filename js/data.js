/* ==========================================================================
   Mock data plus a small localStorage-backed store.
   Swap these arrays for real data when it exists.
   ========================================================================== */

const IMG = "assets/images/";

const CURRENT_USER = {
  id: "strawberrylovr67",
  name: "Big Jinner",
  handle: "@strawberrylover",
  sidebarName: "Big Jinner",
  avatar: IMG + "avatar-cat.png",
  sidebarAvatar: IMG + "avatar-cat.png",
};

/* Everyone who posts or comments. `banner` is the colour of their profile
   banner (profile.html?user=<id>). */
const USERS = {
  strawberrylovr67: { name: "strawberrylovr67", handle: "@strawberrylover", avatar: IMG + "avatar-strawberry.jpg", banner: "#8bbdff" },
  harrypark:        { name: "Harry Park",       handle: "@harrypark",       avatar: IMG + "cover-buttons.jpg",     banner: "#ffc9a8" },
  kennyween:        { name: "Kenny Ween",       handle: "@kennyween",       avatar: IMG + "commenter-1.jpg",       banner: "#c9e7b8" },
  yugnasoto:        { name: "Yugna Soto",       handle: "@yugnasews",       avatar: IMG + "commenter-yugna.jpg",   banner: "#f6c6dc" },
  threadqueen:      { name: "threadqueen",      handle: "@threadqueen",     avatar: IMG + "commenter-3.jpg",       banner: "#d9c8ff" },
  patchwork_pal:    { name: "patchwork_pal",    handle: "@patchwork_pal",   avatar: IMG + "commenter-4.jpg",       banner: "#ffe3a3" },
  mochistitches:    { name: "mochi.stitches",   handle: "@mochi.stitches",  avatar: IMG + "avatar-bunny.jpg",      banner: "#ffd1d6" },
  catcrafts:        { name: "catcrafts",        handle: "@catcrafts",       avatar: IMG + "profile-avatar.png",    banner: "#bfe5e0" },
  pinnedbyjo:       { name: "pinnedbyjo",       handle: "@pinnedbyjo",      avatar: IMG + "commenter-2.jpg",       banner: "#c8d7ff" },
  sanakasio:        { name: "San Kasio",        handle: "@sankasio",        avatar: IMG + "commenter-5.jpg",       banner: "#e7d3bf" },
  sewsam:           { name: "sew.sam",          handle: "@sew.sam",         avatar: IMG + "cover-hand-sewing.jpg", banner: "#cfe8ff" },
};

/* Draft moodboards ("Draft" tab). Clicking one opens the teammate's Draft page. */
// `notes` are the sticky notes already on that draft board (whiteboard.html?id=…).
const DRAFTS = [
  { title: "Fruit themed shirts",    time: "20 mins", image: IMG + "draft-shirt.jpg",
    notes: ["Apple patch: floral scrap with a pinked red edge", "Use leftover buttons for the seeds + leaf"] },
  { title: "8-ball hoodie patch",    time: "1 hr",    image: IMG + "post-1.jpg",
    notes: ["Black felt circle, white 8 on top", "Loose running stitch so it looks hand-done"] },
  { title: "Tank top pattern",       time: "45 mins", image: IMG + "post-2.jpg",
    notes: ["Lower the neckline 2 cm", "Check bust + waist before cutting"] },
  { title: "Sketchbook tees",        time: "2 hrs",   image: IMG + "post-3.jpg",
    notes: ["Pick 3 doodles to screen print", "Navy ink on white tees"] },
  { title: "Thrifted notions",       time: "10 mins", image: IMG + "post-4.jpg",
    notes: ["Sort thread by colour", "Keep the vintage spools for display"] },
  { title: "Button collection",      time: "35 mins", image: IMG + "cover-buttons.jpg",
    notes: ["Match buttons in sets of 4", "Glass ones for the cardigan"] },
  { title: "Hand stitched linen",    time: "3 hrs",   image: IMG + "cover-hand-sewing.jpg",
    notes: ["Backstitch the side seams", "Press every seam as you go"] },
  { title: "Plushie bunny",          time: "1.5 hrs", image: IMG + "cover-bunny.jpg",
    notes: ["Minky fabric, 6 mm seam allowance", "Embroider the face before stuffing"] },
  { title: "Patchwork tote bag",     time: "50 mins", image: IMG + "cover-patchwork.jpg",
    notes: ["Four 15 cm squares per side", "Box the corners for a flat base"] },
].map((d, i) => ({ id: `draft-${i + 1}`, ...d }));

/* Finished keyrings ("Keyrings" tab). Clicking one opens the teammate's Keyring page.
   `hue` tints the keyring illustration so each one looks different. */
/* Each keyring picture hangs a different acrylic charm (heart, star, flower or cloud),
   picked from its id so the same keyring always shows the same one. */
const KEYRING_CHARMS = ["heart", "star", "flower", "cloud"];
const charmImage = (charm) => IMG + (charm === "heart" ? "keyring.png" : `keyring-${charm}.png`);
function keyringImage(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return charmImage(KEYRING_CHARMS[h % KEYRING_CHARMS.length]);
}

const KEYRINGS = [
  { title: "Anime shirt project",  cards: 5, time: "20 mins", hue: 0 },
  { title: "Fruit themed shirts",  cards: 7, time: "1 hr",    hue: 160 },
  { title: "8-ball hoodie",        cards: 4, time: "45 mins", hue: 200 },
  { title: "Denim upcycle",        cards: 6, time: "2 hrs",   hue: 250 },
  { title: "Embroidered tote",     cards: 3, time: "30 mins", hue: 40 },
  { title: "Plushie bunny",        cards: 8, time: "3 hrs",   hue: 300 },
  { title: "Linen shirt alter",    cards: 5, time: "1.5 hrs", hue: 100 },
  { title: "Patchwork quilt",      cards: 9, time: "6 hrs",   hue: 320 },
  { title: "Button earrings",      cards: 2, time: "15 mins", hue: 20 },
].map((k, i) => ({ id: `keyring-${i + 1}`, image: charmImage(KEYRING_CHARMS[i % KEYRING_CHARMS.length]), ...k }));

/* Other people's draft boards and keyrings, attached to their posts. They open
   view-only (nothing saves, no Public / Private) and never show on your Home
   or Profile. `owner` is the user who made it. */
const OTHER_DRAFTS = [
  { id: "draft-harry-67", owner: "harrypark", title: "Project #67: hoodie patch", time: "28 hrs", image: IMG + "post-1.jpg",
    notes: ["Satin stitch border in 40 wt poly thread", "Baste by hand first so the fleece doesn't ripple"] },
  { id: "draft-mochi-1", owner: "mochistitches", title: "Bunny plushie pattern", time: "10 hrs", image: IMG + "cover-bunny.jpg",
    notes: ["Cut minky with the pile running down", "Toast bed: felt crust, foam inside"] },
  { id: "draft-patch-1", owner: "patchwork_pal", title: "Four-patch quilt block", time: "12 hrs", image: IMG + "cover-patchwork.jpg",
    notes: ["Press seams to the dark side so they nest", "Trim every block to 6.5 in before joining"] },
  { id: "draft-harry-2", owner: "harrypark", title: "New machine test sampler", time: "2 hrs", image: IMG + "ov-machine-sewing.webp",
    notes: ["Try every stitch on one cotton scrap", "Label each row with the stitch number"] },
  { id: "draft-harry-gift", owner: "harrypark", private: true, title: "Birthday gift (secret)", time: "4 hrs", image: IMG + "ov-sewing-hands.webp",
    notes: ["Don't post this one yet!", "Wrap by Friday"] },
  { id: "draft-patch-3", owner: "patchwork_pal", title: "Hexie quilt (EPP)", time: "40 hrs", image: IMG + "ov-quilt-hexagon.webp",
    notes: ["Baste each hexie over a paper template", "Whip stitch with tiny bites so it doesn't show", "Pop the papers out once a hexie is surrounded"] },
  { id: "draft-mochi-2", owner: "mochistitches", title: "Lined tote bag", time: "3 hrs", image: IMG + "ov-bag-red.webp",
    notes: ["Interface the outer panels", "Leave a gap in the lining to turn it"] },
];

const OTHER_KEYRINGS = [
  { id: "keyring-harry-67", owner: "harrypark", draft: "draft-harry-67", title: "Project #67: hoodie patch", cards: 6, time: "28 hrs", hue: 200 },
  { id: "keyring-mochi-1", owner: "mochistitches", draft: "draft-mochi-1", title: "Bunny plushie pattern", cards: 8, time: "10 hrs", hue: 300 },
  { id: "keyring-san-1", owner: "sanakasio", title: "Boro-style patched jacket", cards: 7, time: "18 hrs", hue: 220 },
  { id: "keyring-san-2", owner: "sanakasio", private: true, title: "Sashiko coasters", cards: 3, time: "2 hrs", hue: 40 },
  { id: "keyring-mochi-2", owner: "mochistitches", draft: "draft-mochi-2", title: "Lined tote bag", cards: 4, time: "3 hrs", hue: 0 },
  { id: "keyring-patch-3", owner: "patchwork_pal", draft: "draft-patch-3", title: "Hexie quilt (EPP)", cards: 5, time: "40 hrs", hue: 140 },
].map((k) => ({ image: keyringImage(k.id), ...k }));

/** Someone else's draft boards / keyrings that they've made public (shown on their profile). */
const publicDraftsOf = (userId) => OTHER_DRAFTS.filter((d) => d.owner === userId && !d.private);
const publicKeyringsOf = (userId) => OTHER_KEYRINGS.filter((k) => k.owner === userId && !k.private);

const getDraft = (id) => DRAFTS.find((d) => d.id === id) || OTHER_DRAFTS.find((d) => d.id === id);
// Also finds keyrings you finished yourself (saved by Boards, at the end of this file).
const getKeyring = (id) => KEYRINGS.find((k) => k.id === id) || OTHER_KEYRINGS.find((k) => k.id === id) || Boards.keyringCard(id);

/* ---------- Comments ----------
   Each comment is [author, text, date, likes, replies?]; replies use the
   same shape and can nest. */

function thread(postId, lines, prefix = "c") {
  return lines.map(([author, text, date, likes, replies = []], i) => {
    const id = `${postId}-${prefix}${i}`;
    return { id, author, date, likes, text, replies: thread(postId, replies, `${prefix}${i}r`) };
  });
}

/** Total number of comments in a thread, replies included. */
const countThread = (list) => list.reduce((n, c) => n + 1 + countThread(c.replies), 0);

/* ---------- Posts ---------- */

/* The tag set from Figma ("Tags"). Each tag always has the same colour.
   icon is a file in assets/icons/tags/, and blurb is the short line under
   the tag in Explore search's "Popular tags". */
const T = {
  moodboard:   { label: "Draft Board",       color: "pink",      icon: "moodboard",    blurb: "Look at others' process" },
  beginner:    { label: "Beginner-Friendly", color: "purple",    icon: "beginner",     blurb: "Easy first projects" },
  intermediate:{ label: "Intermediate",      color: "orange",    icon: "intermediate", blurb: "Level up your skills" },
  advanced:    { label: "Advanced",          color: "pink",      icon: "advanced",     blurb: "For seasoned sewists" },
  embroidery:  { label: "Embroidery",        color: "turquoise", icon: "embroidery",   blurb: "Stitch it by hand" },
  upcycle:     { label: "Upcycling",         color: "orange",    icon: "upcycling",    blurb: "New life for old clothes" },
  hoodie:      { label: "Hoodie",            color: "purple",    icon: "hoodie",       blurb: "Cozy makes" },
  tshirt:      { label: "T-Shirt",           color: "turquoise", icon: "tshirt",       blurb: "Tees and tops" },
  trinkets:    { label: "Trinkets",          color: "orange",    icon: "trinkets",     blurb: "Small, quick makes" },
  accessories: { label: "Accessories",       color: "turquoise", icon: "accessories",  blurb: "Bags, hats and more" },
};
const ALL_TAGS = Object.values(T);

/* Posts by CURRENT_USER show under "Posts"; anyone's post can be
   favourited and then shows under "Favourites".
   `saves` does NOT include the current user's own save. That is added
   on top when the post is in their favourites.
   `comments` is filled in from the thread at the bottom of this list. */
const POSTS = [
  /* ---- My posts ---- */
  {
    id: "my-post-1", author: "strawberrylovr67", title: "Moodboard + Feedback :)", cover: IMG + "moodboard-post.jpg",
    projectTitle: "Spring Moodboard", timeSpent: "6h spent", date: "November 2, 2026",
    body: "Putting together a moodboard for my next set of tops. I'm going for soft, worn-in textures, pressed flowers and a lot of off-white. Would love feedback on whether the colour story feels cohesive or if I should cut some of the darker photos.",
    tags: [T.moodboard, T.beginner], gallery: [IMG + "moodboard-post.jpg", IMG + "cover-hand-sewing.jpg", IMG + "cover-spool.jpg"],
    likes: 47, shares: 2, saves: 1,
    thread: thread("my-post-1", [
      ["catcrafts", "The pressed flower corner is so pretty. I'd keep a couple of the darker photos though, they stop the whole board from looking washed out.", "November 3, 2026", 9, [
        ["strawberrylovr67", "Good call, I'll try a version with just two of them and see how it feels.", "November 3, 2026", 2],
        ["sewsam", "Agree! A bit of contrast makes the off-whites look intentional instead of faded.", "November 3, 2026", 3],
      ]],
      ["pinnedbyjo", "This gives me cottage vibes. What fabric are you thinking for the base? Linen would wrinkle in exactly the right way for this.", "November 4, 2026", 4, [
        ["strawberrylovr67", "I was thinking cotton voile but linen sounds perfect, maybe a linen-cotton blend so it's less stiff?", "November 4, 2026", 2, [
          ["pinnedbyjo", "Yes! Blends are way easier to sew too, they don't shift as much as pure linen.", "November 4, 2026", 3],
        ]],
      ]],
      ["yugnasoto", "If you want to tie it together, pull one accent colour from the flowers (that dusty pink) and use it for topstitching on every top.", "November 5, 2026", 7],
    ]),
  },
  {
    id: "my-post-2", author: "strawberrylovr67", title: "Apple patch tank top", cover: IMG + "draft-shirt.jpg",
    draft: "draft-1", keyring: "keyring-2",
    projectTitle: "Fruit Tank", timeSpent: "4h spent", date: "October 28, 2026",
    body: "Finished the apple tank! The patch is a scrap of floral cotton with a pinked red border, and I used leftover buttons for the seeds and leaves. Tip: stabilise the knit with a bit of interfacing before you stitch, otherwise it puckers.",
    tags: [T.upcycle, T.embroidery, T.tshirt], gallery: [IMG + "draft-shirt.jpg", IMG + "cover-buttons.jpg", IMG + "ov-buttons-jar.webp", IMG + "post-4.jpg", IMG + "ov-sewing-kit.webp", IMG + "ov-machine-sewing.webp"],
    likes: 112, shares: 9, saves: 23,
    thread: thread("my-post-2", [
      ["mochistitches", "The button leaves are genius. Did you sew them through both layers?", "October 29, 2026", 15, [
        ["strawberrylovr67", "Yep! With a tiny square of felt behind so they don't pull the knit.", "October 29, 2026", 6],
      ]],
      ["harrypark", "That interfacing tip saved my last tee, thank you. Do you use fusible or the tear-away kind?", "October 30, 2026", 3, [
        ["strawberrylovr67", "Lightweight fusible on the inside, then I trim it close to the stitching so it doesn't feel stiff.", "October 30, 2026", 5],
        ["threadqueen", "Tear-away is nice for embroidery but fusible is better for patches that get washed a lot.", "October 30, 2026", 8],
      ]],
      ["kennyween", "How did you get such an even zigzag around the patch? Mine always wanders off the edge.", "October 31, 2026", 4, [
        ["sewsam", "Not OP but slowing the machine right down and watching the needle, not the presser foot, helped me loads.", "October 31, 2026", 6],
      ]],
    ]),
  },
  {
    id: "my-post-3", author: "strawberrylovr67", title: "Which button should I use?", cover: IMG + "cover-buttons.jpg",
    draft: "draft-6",
    projectTitle: "Cardigan Refresh", timeSpent: "1h spent", date: "October 20, 2026",
    body: "Replacing the plastic buttons on a thrifted cardigan. I dumped my whole tin out and now I can't decide. Pastel mismatched, or all the same wooden ones?",
    tags: [T.upcycle, T.beginner], gallery: [IMG + "cover-buttons.jpg", IMG + "cover-button-art.jpg", IMG + "post-4.jpg"],
    likes: 31, shares: 1, saves: 4,
    thread: thread("my-post-3", [
      ["threadqueen", "Mismatched pastels 100%. It's a cardigan, let it be fun.", "October 20, 2026", 11],
      ["sanakasio", "Wooden if you want it to go with everything. Just check the shank size fits the existing buttonholes first!", "October 21, 2026", 5, [
        ["strawberrylovr67", "Oh I didn't even think about that, some of the pastel ones are definitely bigger.", "October 21, 2026", 1],
        ["sanakasio", "Hold each one up to the buttonhole, it should slide through with a tiny bit of a squeeze.", "October 21, 2026", 4],
      ]],
      ["patchwork_pal", "Middle ground: same size, same shape, different pastel colours. Looks planned but still playful.", "October 22, 2026", 9],
    ]),
  },
  {
    id: "my-post-4", author: "strawberrylovr67", title: "First tank top pattern", cover: IMG + "post-2.jpg",
    draft: "draft-3",
    projectTitle: "Drafting Basics", timeSpent: "9h spent", date: "October 12, 2026",
    body: "Drafted my first bodice block from my own measurements and turned it into a simple tank. The darts took three tries. Sharing the flat pattern in case it helps anyone starting out.",
    tags: [T.tshirt, T.intermediate], gallery: [IMG + "post-2.jpg", IMG + "post-3.jpg", IMG + "cover-needle.jpg"],
    likes: 64, shares: 15, saves: 30,
    thread: thread("my-post-4", [
      ["yugnasoto", "Your darts look really clean. Did you use a french curve?", "October 13, 2026", 8, [
        ["strawberrylovr67", "Just a dinner plate and a lot of erasing haha", "October 13, 2026", 12],
      ]],
      ["harrypark", "Did you add seam allowance to the block or sew it as drafted? I always forget and end up with something two sizes too small.", "October 14, 2026", 6, [
        ["strawberrylovr67", "Added 1.5 cm everywhere after drafting. I write it on every pattern piece now so I don't forget.", "October 14, 2026", 7],
      ]],
      ["sewsam", "Make a muslin out of an old bedsheet before cutting the good fabric. Saved me so much heartbreak on my first block.", "October 15, 2026", 10],
    ]),
  },
  {
    id: "my-post-5", author: "strawberrylovr67", title: "Pincushion from scraps", cover: IMG + "cover-pincushion.jpg",
    projectTitle: "Tomato Pincushion", timeSpent: "2h spent", date: "October 5, 2026",
    body: "Made a little tomato pincushion out of the red scraps from my last project. Stuffed it with crushed walnut shells so it keeps my pins sharp.",
    tags: [T.trinkets, T.beginner], gallery: [IMG + "cover-pincushion.jpg", IMG + "cover-spool.jpg", IMG + "cover-buttons.jpg"],
    likes: 28, shares: 0, saves: 6,
    thread: thread("my-post-5", [
      ["catcrafts", "Walnut shells?? Learning something new today. Where do you get them?", "October 6, 2026", 7, [
        ["strawberrylovr67", "Pet stores sell them as reptile bedding! One bag will last forever.", "October 6, 2026", 9],
      ]],
      ["pinnedbyjo", "Heads up for anyone with nut allergies in the house, steel wool or emery sand works the same way.", "October 6, 2026", 11],
    ]),
  },
  {
    id: "my-post-6", author: "strawberrylovr67", title: "Sketchbook tee ideas", cover: IMG + "post-3.jpg",
    draft: "draft-4",
    projectTitle: "Tee Concepts", timeSpent: "3h spent", date: "September 29, 2026",
    body: "A page of tee ideas I want to embroider this winter. Planning to start with the dice one. Let me know which you'd wear!",
    tags: [T.moodboard, T.embroidery, T.tshirt], gallery: [IMG + "post-3.jpg", IMG + "ov-embroidered-blouse.webp", IMG + "ov-cross-stitch.webp"],
    likes: 53, shares: 4, saves: 12,
    thread: thread("my-post-6", [
      ["pinnedbyjo", "The 8-ball one!! Please make it.", "September 30, 2026", 10],
      ["mochistitches", "For embroidering on tees, use a stretchy cut-away stabiliser and a hoop that's a bit bigger than the design so you don't stretch the knit.", "September 30, 2026", 14, [
        ["strawberrylovr67", "Ahh this is exactly what I needed, my last attempt went wavy.", "September 30, 2026", 3],
        ["mochistitches", "Wavy usually means the fabric got stretched in the hoop. Hoop the stabiliser tight and float the tee on top!", "October 1, 2026", 8],
      ]],
    ]),
  },
  {
    id: "my-post-7", author: "strawberrylovr67", title: "Thrift haul: notions", cover: IMG + "post-4.jpg",
    draft: "draft-5",
    projectTitle: "Notion Haul", timeSpent: "1h spent", date: "September 21, 2026",
    body: "Found a whole box of vintage thread, bias tape and a few metal bobbins at the thrift store for $4. Sorting through it all this weekend.",
    tags: [T.upcycle], gallery: [IMG + "post-4.jpg", IMG + "ov-sewing-notions.jpg", IMG + "ov-spools-blue.webp"],
    likes: 89, shares: 3, saves: 8,
    thread: thread("my-post-7", [
      ["patchwork_pal", "$4?! I'm so jealous.", "September 21, 2026", 6],
      ["threadqueen", "Test the old thread before using it: give a strand a sharp tug. If it snaps easily it's dried out and better for basting only.", "September 22, 2026", 13, [
        ["strawberrylovr67", "Just tried this and two of the spools snapped instantly. Basting thread it is!", "September 22, 2026", 4],
      ]],
      ["kennyween", "Check the bobbins fit your machine before mixing them in. Wrong size bobbins cause the weirdest tension problems.", "September 23, 2026", 5],
    ]),
  },
  {
    id: "my-post-8", author: "strawberrylovr67", title: "Hand stitching practice", cover: IMG + "cover-hand-sewing.jpg",
    draft: "draft-7", keyring: "keyring-7",
    projectTitle: "Running Stitch", timeSpent: "5h spent", date: "September 14, 2026",
    body: "Spent the afternoon practicing running and back stitches on linen scraps. Slow, but weirdly relaxing. Next up: blind hems.",
    tags: [T.beginner], gallery: [IMG + "cover-hand-sewing.jpg", IMG + "ov-sewing-hands.webp", IMG + "ov-spools-thimble.webp"],
    likes: 40, shares: 2, saves: 5,
    thread: thread("my-post-8", [
      ["harrypark", "Blind hems are worth it, they look so much nicer than a machine hem on trousers.", "September 15, 2026", 4],
      ["yugnasoto", "Run your thread through beeswax first. It stops it tangling and knotting every few stitches.", "September 15, 2026", 9, [
        ["strawberrylovr67", "My thread tangles ALL the time, trying this tonight.", "September 15, 2026", 2],
        ["catcrafts", "Also cut shorter lengths, about forearm length. Long thread is the main tangle culprit.", "September 16, 2026", 6],
      ]],
    ]),
  },
  {
    id: "my-post-9", author: "strawberrylovr67", title: "Patchwork square test", cover: IMG + "cover-patchwork.jpg",
    keyring: "keyring-8",
    projectTitle: "Patchwork Test", timeSpent: "2h spent", date: "September 2, 2026",
    body: "Testing a four-patch layout before I commit to a full quilt top. Thinking pastel lilac, pink and blue.",
    tags: [T.moodboard, T.intermediate], gallery: [IMG + "cover-patchwork.jpg", IMG + "ov-quilt-hexagon.webp", IMG + "ov-quilt-diamond.webp"],
    likes: 36, shares: 1, saves: 3,
    thread: thread("my-post-9", [
      ["mochistitches", "Lilac and pink is such a good combo.", "September 3, 2026", 3],
      ["patchwork_pal", "Take a black and white photo of your layout. If all the squares look the same grey, add one darker fabric so the pattern actually shows.", "September 3, 2026", 12, [
        ["strawberrylovr67", "Whoa they really are all the same grey. Adding a deeper blue!", "September 4, 2026", 5],
      ]],
    ]),
  },

  /* ---- Other people's posts ---- */
  {
    id: "post-harry-67", author: "harrypark", title: "Project #67: hoodie patch", cover: IMG + "post-1.jpg",
    draft: "draft-harry-67", keyring: "keyring-harry-67",
    projectTitle: "Project #67", timeSpent: "28h spent", date: "October 16, 2026",
    body: "Make sure you have a sewing machine, a needle, and thread before getting started. For this project, I gave an old piece of clothing a fresh look with a few simple alterations. Getting the fit right took some trial and error, but I learned a lot along the way. I started by pinning the areas I wanted to adjust, then carefully stitched and tried it on between changes. My biggest tip: measure twice, try it on as you go, and take your time with the finishing touches. A little patience can make a big difference in the final result!",
    tags: [T.moodboard, T.beginner, T.embroidery, T.hoodie], gallery: [IMG + "post-1.jpg", IMG + "post-2.jpg", IMG + "post-3.jpg", IMG + "post-4.jpg", IMG + "ov-machine-sewing.webp", IMG + "ov-sewing-hands.webp", IMG + "ov-spools.webp", IMG + "ov-shears.webp"],
    likes: 24, shares: 3, saves: 1,
    thread: thread("post-harry-67", [
      ["kennyween", "Love the 8-ball patch! How did you keep the hoodie fleece from stretching while you sewed it on? Mine always ends up rippled around the edges.", "October 16, 2026", 21, [
        ["harrypark", "Lots of pins, a walking foot, and I lowered the presser foot pressure. Basting it by hand first helped the most though.", "October 17, 2026", 14],
        ["threadqueen", "A walking foot is a game changer for knits. If you don't have one, putting tissue paper under the fabric works in a pinch.", "October 17, 2026", 9, [
          ["kennyween", "Tissue paper trick is wild, it just tears right off after?", "October 18, 2026", 3],
          ["threadqueen", "Yep, use a short stitch length and it pulls away cleanly.", "October 18, 2026", 6],
        ]],
      ]],
      ["yugnasoto", "What thread did you use for the satin stitch border? It looks so smooth and shiny.", "October 18, 2026", 12, [
        ["harrypark", "Polyester embroidery thread, 40 weight. Cotton looked a bit flat in comparison.", "October 18, 2026", 7],
      ]],
      ["sanakasio", "Measure twice, try it on as you go is so true. I recut a sleeve three times last week because I skipped the try-on step.", "October 19, 2026", 16],
      ["sewsam", "Did you pre-wash the patch fabric? Cotton patches on a poly hoodie can shrink and pucker after the first wash.", "October 20, 2026", 10, [
        ["harrypark", "Learned that one the hard way on project #52. Always pre-wash now!", "October 20, 2026", 8],
      ]],
    ]),
  },
  {
    id: "post-thread-1", author: "threadqueen", title: "Thread colour cheat sheet", cover: IMG + "cover-spool.jpg",
    projectTitle: "Thread Guide", timeSpent: "3h spent", date: "October 30, 2026",
    body: "When in doubt, go one shade darker than your fabric. Lighter thread shows every wobble. I made a little chart of my go-to spools for common fabric colours.",
    tags: [T.beginner], gallery: [IMG + "cover-spool.jpg", IMG + "ov-spools.webp", IMG + "ov-thread-burlap.webp"],
    likes: 205, shares: 40, saves: 87,
    thread: thread("post-thread-1", [
      ["kennyween", "One shade darker is the best advice I've ever gotten.", "October 31, 2026", 22],
      ["catcrafts", "What about prints with lots of colours? I never know what to pick.", "October 31, 2026", 15, [
        ["threadqueen", "Match the most common background colour, or go with a medium grey. Grey disappears into almost any busy print.", "October 31, 2026", 19],
        ["pinnedbyjo", "Unspool a few inches and lay the strand across the fabric instead of holding up the whole spool. Looks totally different.", "November 1, 2026", 13],
      ]],
      ["strawberrylovr67", "Printing this and sticking it above my machine, thank you!", "November 1, 2026", 4],
    ]),
  },
  {
    id: "post-thread-2", author: "threadqueen", title: "Needle sizes, explained", cover: IMG + "cover-needle.jpg",
    projectTitle: "Needle Sizes", timeSpent: "2h spent", date: "October 8, 2026",
    body: "Smaller number = finer needle. 70/10 for silks and lightweight cotton, 90/14 for denim and canvas. Change your needle every project, seriously.",
    tags: [T.beginner], gallery: [IMG + "cover-needle.jpg", IMG + "ov-sewing-kit.webp", IMG + "ov-shears.webp"],
    likes: 98, shares: 18, saves: 45,
    thread: thread("post-thread-2", [
      ["sanakasio", "Every project?? Okay okay I'll stop being stubborn.", "October 9, 2026", 9, [
        ["threadqueen", "Or every 8 hours of sewing! A dull needle is behind most skipped stitches.", "October 9, 2026", 12],
      ]],
      ["harrypark", "Does this apply to knits too? I keep getting skipped stitches on jersey.", "October 10, 2026", 7, [
        ["threadqueen", "Knits need a ballpoint or stretch needle. A regular sharp one pierces the fibres and skips. Try a 75/11 stretch.", "October 10, 2026", 15],
        ["harrypark", "Switched to a stretch needle and it's perfect now. Wish I'd asked months ago.", "October 11, 2026", 6],
      ]],
    ]),
  },
  {
    id: "post-patch-1", author: "patchwork_pal", title: "Four-patch quilt block", cover: IMG + "cover-patchwork.jpg",
    draft: "draft-patch-1",
    projectTitle: "Quilt Block #3", timeSpent: "12h spent", date: "October 25, 2026",
    body: "Block three of my sampler quilt. Pressing your seams open makes the corners line up so much better. Starch is your friend.",
    tags: [T.advanced], gallery: [IMG + "cover-patchwork.jpg", IMG + "ov-quilt-diamond.webp", IMG + "ov-quilt-stars.webp"],
    likes: 76, shares: 6, saves: 19,
    thread: thread("post-patch-1", [
      ["yugnasoto", "Those points are perfect.", "October 26, 2026", 5],
      ["sewsam", "Open or to the side? My quilting teacher swears by pressing to the dark side so the seams nest.", "October 26, 2026", 8, [
        ["patchwork_pal", "Both work! Nesting is easier for beginners. Open is flatter, which I like for blocks with lots of seams meeting.", "October 26, 2026", 11],
      ]],
      ["mochistitches", "Do you starch before or after cutting?", "October 27, 2026", 4, [
        ["patchwork_pal", "Before! Starched fabric cuts way more accurately and doesn't stretch on the bias.", "October 27, 2026", 9],
      ]],
    ]),
  },
  {
    id: "post-patch-2", author: "patchwork_pal", title: "Button art print", cover: IMG + "cover-button-art.jpg",
    projectTitle: "Button Print", timeSpent: "4h spent", date: "October 2, 2026",
    body: "Not sewing exactly, but I made a screen print inspired by my button tin. Thinking of stitching it onto a tote next.",
    tags: [T.moodboard, T.upcycle, T.accessories], gallery: [IMG + "cover-button-art.jpg", IMG + "cover-buttons.jpg", IMG + "cover-patchwork.jpg"],
    likes: 142, shares: 25, saves: 33,
    thread: thread("post-patch-2", [
      ["catcrafts", "Would buy this as a patch!", "October 3, 2026", 14],
      ["kennyween", "If you put it on a tote, heat-set the ink with an iron first so it doesn't fade in the wash.", "October 3, 2026", 7, [
        ["patchwork_pal", "Good reminder! Press cloth on top, 3-4 minutes on the cotton setting, right?", "October 3, 2026", 3],
        ["kennyween", "Exactly that. Keep the iron moving so it doesn't scorch.", "October 4, 2026", 5],
      ]],
    ]),
  },
  {
    id: "post-yugna-1", author: "yugnasoto", title: "Slow sewing by hand", cover: IMG + "cover-hand-sewing.jpg",
    projectTitle: "Linen Mending", timeSpent: "16h spent", date: "October 19, 2026",
    body: "Mended my grandma's linen tablecloth entirely by hand. Visible mending with pink thread so the repair is part of the story now.",
    tags: [T.upcycle, T.embroidery], gallery: [IMG + "cover-hand-sewing.jpg", IMG + "ov-sewing-hands.webp", IMG + "ov-boro-jacket.webp"],
    likes: 310, shares: 52, saves: 120,
    thread: thread("post-yugna-1", [
      ["threadqueen", "Visible mending is so special. Beautiful work.", "October 20, 2026", 30],
      ["pinnedbyjo", "What stitch did you use for the holes? I have a linen shirt with a tear at the elbow.", "October 20, 2026", 18, [
        ["yugnasoto", "Darning for the small holes, and a little patch from behind with sashiko-style running stitches for the bigger tear.", "October 20, 2026", 24],
        ["sanakasio", "For elbows I'd go with the patch, they get so much wear that darning alone wears through again.", "October 21, 2026", 10],
      ]],
      ["strawberrylovr67", "The pink thread on linen is so lovely. Was it embroidery floss or regular thread?", "October 21, 2026", 6, [
        ["yugnasoto", "Two strands of embroidery floss! Thick enough to show but still soft.", "October 21, 2026", 9],
      ]],
    ]),
  },
  {
    id: "post-yugna-2", author: "yugnasoto", title: "Tin of vintage buttons", cover: IMG + "cover-buttons.jpg",
    projectTitle: "Button Sorting", timeSpent: "1h spent", date: "September 27, 2026",
    body: "Sorted my inherited button tin by colour. Found a few glass ones from the 50s! Any ideas what to make with them?",
    tags: [T.trinkets, T.upcycle], gallery: [IMG + "cover-buttons.jpg", IMG + "ov-buttons-jar.webp", IMG + "cover-button-art.jpg"],
    likes: 57, shares: 2, saves: 7,
    thread: thread("post-yugna-2", [
      ["strawberrylovr67", "Earrings!! Glass buttons make the cutest earrings.", "September 28, 2026", 8],
      ["harrypark", "Use them on a coat. Vintage glass buttons on a plain wool coat would look amazing.", "September 28, 2026", 6, [
        ["yugnasoto", "Ooh I do have a navy coat that needs new buttons.", "September 28, 2026", 2],
        ["threadqueen", "Sew them on with a thread shank so they sit above the thick wool and the coat closes properly.", "September 29, 2026", 11],
      ]],
    ]),
  },
  {
    id: "post-mochi-1", author: "mochistitches", title: "Bunny plushie pattern", cover: IMG + "cover-bunny.jpg",
    draft: "draft-mochi-1", keyring: "keyring-mochi-1",
    projectTitle: "Bunny Plush", timeSpent: "10h spent", date: "October 22, 2026",
    body: "My bunny plush is finally done! Minky fabric, embroidered face, and the toast bed is felt. Pattern is free in my profile if you want to try it.",
    tags: [T.trinkets, T.embroidery, T.intermediate], gallery: [IMG + "cover-bunny.jpg", IMG + "cover-pincushion.jpg", IMG + "cover-spool.jpg", IMG + "ov-sewing-tin.webp", IMG + "ov-cross-stitch.webp", IMG + "ov-shears.webp", IMG + "ov-spools.webp"],
    likes: 420, shares: 80, saves: 201,
    thread: thread("post-mochi-1", [
      ["pinnedbyjo", "THE TOAST BED. I can't.", "October 22, 2026", 41],
      ["catcrafts", "Minky makes such a mess when I cut it. Any tips?", "October 23, 2026", 22, [
        ["mochistitches", "Cut from the back with small snips, only through the backing, then pull apart. Then lint roll every edge before sewing!", "October 23, 2026", 35],
        ["sewsam", "Also clip, don't pin. Minky shifts around pins like crazy.", "October 23, 2026", 14],
      ]],
      ["kennyween", "How do you get the face so symmetrical? Mine always ends up looking a bit surprised.", "October 24, 2026", 18, [
        ["mochistitches", "Embroider the face before sewing the head together, while the fabric is flat in a hoop. Way easier to line up.", "October 24, 2026", 27],
      ]],
      ["strawberrylovr67", "Just downloaded the pattern, making one this weekend!", "October 25, 2026", 5],
    ]),
  },
  {
    id: "post-jo-1", author: "pinnedbyjo", title: "Pincushion collection", cover: IMG + "cover-pincushion.jpg",
    projectTitle: "Pin Organizing", timeSpent: "2h spent", date: "October 11, 2026",
    body: "My pincushion has gotten out of hand. Sorting glass heads from plastic heads so I stop melting them with the iron.",
    tags: [T.beginner, T.trinkets], gallery: [IMG + "cover-pincushion.jpg", IMG + "cover-buttons.jpg", IMG + "cover-needle.jpg"],
    likes: 33, shares: 1, saves: 4,
    thread: thread("post-jo-1", [
      ["harrypark", "Learned the plastic head lesson the hard way too.", "October 12, 2026", 6],
      ["sanakasio", "I keep a magnetic dish next to the machine for pins I pull out while sewing. No more pins in the carpet.", "October 12, 2026", 9, [
        ["pinnedbyjo", "Need one of these, I've stepped on way too many pins.", "October 12, 2026", 3],
      ]],
    ]),
  },

  /* ---- More posts (photos: Openverse, CC0 / public domain; see assets/images/CREDITS.md) ---- */
  {
    id: "post-patch-3", author: "patchwork_pal", title: "Hexagon quilt by hand (EPP)", cover: IMG + "ov-quilt-hexagon.webp",
    draft: "draft-patch-3", keyring: "keyring-patch-3", // top of Explore: shows the draft board + keyring buttons straight away
    projectTitle: "Hexie Quilt", timeSpent: "40h spent", date: "December 1, 2026",
    body: "English paper piecing is slow but so satisfying. Every hexagon is basted over a paper template and whip stitched to its neighbours. This is about a third of the quilt top. Pop the papers out once a hexie is surrounded on all sides!",
    tags: [T.advanced], gallery: [IMG + "ov-quilt-hexagon.webp", IMG + "ov-quilt-diamond.webp", IMG + "ov-quilt-stars.webp", IMG + "cover-patchwork.jpg", IMG + "ov-sewing-notions.jpg", IMG + "ov-sewing-hands.webp", IMG + "cover-pincushion.jpg"],
    likes: 188, shares: 21, saves: 64,
    thread: thread("post-patch-3", [
      ["catcrafts", "How do you keep your stitches invisible on the front?", "December 1, 2026", 12, [
        ["patchwork_pal", "Tiny bites, only catching a couple of threads at the fold, and thread that matches the darker fabric.", "December 1, 2026", 18],
      ]],
      ["sewsam", "Glue basting instead of thread basting saved me hours on my hexies. A fabric glue pen is all you need.", "December 2, 2026", 9],
    ]),
  },
  {
    id: "post-harry-2", author: "harrypark", title: "Finally upgraded my machine", cover: IMG + "ov-machine-sewing.webp",
    projectTitle: "New Machine", timeSpent: "3h spent", date: "December 1, 2026",
    body: "After 66 projects on a hand-me-down machine I finally got a new one. First thing I did was sew a test sampler of every stitch on a scrap of cotton. Any tips for a first-week maintenance routine?",
    tags: [T.beginner], gallery: [IMG + "ov-machine-sewing.webp", IMG + "ov-sewing-hands.webp", IMG + "ov-shears.webp"],
    likes: 74, shares: 2, saves: 9,
    thread: thread("post-harry-2", [
      ["threadqueen", "Brush the lint out of the bobbin area after every project, and one drop of oil where the manual says. That's 90% of it.", "December 1, 2026", 21],
      ["kennyween", "Keep the stitch sampler! Label each row with the setting and you'll never have to guess again.", "December 1, 2026", 11, [
        ["harrypark", "Great idea, writing them on with a fabric marker now.", "December 2, 2026", 4],
      ]],
    ]),
  },
  {
    id: "post-jo-2", author: "pinnedbyjo", title: "Thread wall makeover", cover: IMG + "ov-spools.webp",
    projectTitle: "Thread Storage", timeSpent: "2h spent", date: "November 30, 2026",
    body: "Sorted every spool by colour and put them on a pegboard so I can see what I have. Turns out I own nine almost identical navy threads.",
    tags: [T.beginner], gallery: [IMG + "ov-spools.webp", IMG + "ov-spools-blue.webp", IMG + "ov-thread-burlap.webp"],
    likes: 132, shares: 11, saves: 40,
    thread: thread("post-jo-2", [
      ["yugnasoto", "Keep them out of direct sunlight if you can, the colours fade and the thread gets brittle.", "November 30, 2026", 15],
      ["strawberrylovr67", "Nine navies is so real. I have the same problem with white.", "December 1, 2026", 6],
    ]),
  },
  {
    id: "post-cat-1", author: "catcrafts", title: "Cross stitch roses", cover: IMG + "ov-cross-stitch.webp",
    projectTitle: "Rose Sampler", timeSpent: "22h spent", date: "November 28, 2026",
    body: "My first big cross stitch piece! Two strands of floss on 14-count aida. I kept all my top stitches going the same direction, which makes it look so much neater.",
    tags: [T.embroidery, T.beginner], gallery: [IMG + "ov-cross-stitch.webp", IMG + "ov-embroidered-blouse.webp", IMG + "ov-spools-thimble.webp"],
    likes: 96, shares: 8, saves: 27,
    thread: thread("post-cat-1", [
      ["mochistitches", "Same-direction top stitches is the best tip for beginners. It looks so much more even!", "November 28, 2026", 10],
      ["pinnedbyjo", "How are you washing it before framing?", "November 29, 2026", 4, [
        ["catcrafts", "Cool water with a tiny bit of gentle soap, then press face down on a towel so the stitches don't flatten.", "November 29, 2026", 9],
      ]],
    ]),
  },
  {
    id: "post-mochi-2", author: "mochistitches", title: "Lined tote bag in an afternoon", cover: IMG + "ov-bag-red.webp",
    projectTitle: "Floral Tote", timeSpent: "4h spent", date: "November 27, 2026",
    body: "Made a fully lined tote from a fat quarter and some canvas. Boxed corners make it stand up on its own. Free pattern pinned on my profile!",
    tags: [T.accessories, T.beginner], gallery: [IMG + "ov-bag-red.webp", IMG + "ov-machine-sewing.webp", IMG + "ov-sewing-kit.webp"],
    likes: 214, shares: 30, saves: 98,
    thread: thread("post-mochi-2", [
      ["harrypark", "How long do you make the straps? Mine always end up too short to go over my shoulder.", "November 27, 2026", 8, [
        ["mochistitches", "About 60 cm finished. Try a strap on with a tape measure before you cut!", "November 27, 2026", 13],
      ]],
      ["sanakasio", "Add fusible fleece to the outer panels if you want it to look structured.", "November 28, 2026", 7],
    ]),
  },
  {
    id: "post-kenny-1", author: "kennyween", title: "What's in my sewing tin", cover: IMG + "ov-sewing-tin.webp",
    projectTitle: "Sewing Kit", timeSpent: "1h spent", date: "November 25, 2026",
    body: "Put together a travel sewing kit in an old cookie tin: needles, a few thread colours, a thimble, small scissors and safety pins. Fixed a button on the bus yesterday!",
    tags: [T.beginner, T.trinkets], gallery: [IMG + "ov-sewing-tin.webp", IMG + "ov-sewing-kit.webp", IMG + "ov-shears.webp"],
    likes: 58, shares: 6, saves: 22,
    thread: thread("post-kenny-1", [
      ["threadqueen", "Add a needle threader. Threading a needle on a moving bus is a sport.", "November 25, 2026", 14],
      ["catcrafts", "Black, white, navy and grey thread covers almost every emergency.", "November 26, 2026", 9],
    ]),
  },
  {
    id: "post-yugna-3", author: "yugnasoto", title: "Studying traditional embroidery", cover: IMG + "ov-embroidered-shirt.webp",
    projectTitle: "Embroidery Study", timeSpent: "12h spent", date: "November 22, 2026",
    body: "Spent the week at the textile museum sketching embroidered garments. The way the bands of colour are placed along the seams and cuffs is giving me so many ideas for my next shirt.",
    tags: [T.embroidery, T.advanced], gallery: [IMG + "ov-embroidered-shirt.webp", IMG + "ov-embroidered-tunic.webp", IMG + "ov-embroidered-blouse.webp", IMG + "ov-suzani.jpg", IMG + "ov-cross-stitch.webp", IMG + "ov-thread-burlap.webp", IMG + "ov-spools-thimble.webp"],
    likes: 167, shares: 19, saves: 71,
    thread: thread("post-yugna-3", [
      ["sanakasio", "Placing embroidery along the seams also hides any wobbly seam lines. Smart and pretty.", "November 22, 2026", 12],
      ["strawberrylovr67", "Would you do it before or after constructing the shirt?", "November 23, 2026", 5, [
        ["yugnasoto", "Before! Embroider the flat pattern pieces in a hoop, then sew the shirt together.", "November 23, 2026", 11],
      ]],
    ]),
  },
  {
    id: "post-sam-1", author: "sewsam", title: "First quilt top finished!", cover: IMG + "ov-quilt-stars.webp",
    projectTitle: "Star Quilt", timeSpent: "30h spent", date: "November 20, 2026",
    body: "Red, white and blue star blocks for my brother's bed. The points don't all match but I love it anyway. Next step: sandwiching and quilting it, which is honestly terrifying.",
    tags: [T.intermediate], gallery: [IMG + "ov-quilt-stars.webp", IMG + "ov-quilt-diamond.webp", IMG + "ov-sewing-notions.jpg"],
    likes: 121, shares: 7, saves: 33,
    thread: thread("post-sam-1", [
      ["patchwork_pal", "Spray baste the sandwich on the floor and start quilting from the centre out. No puckers!", "November 20, 2026", 17],
      ["kennyween", "Nobody will notice the points from across the room. It looks amazing.", "November 21, 2026", 8],
    ]),
  },
  {
    id: "post-san-1", author: "sanakasio", title: "Boro-style patched jacket", cover: IMG + "ov-boro-jacket.webp",
    keyring: "keyring-san-1",
    projectTitle: "Boro Jacket", timeSpent: "18h spent", date: "November 18, 2026",
    body: "Took a worn-out denim jacket and patched it with scraps of old jeans, boro style. Every patch is held down with rows of running stitch in white sashiko thread.",
    tags: [T.upcycle, T.advanced], gallery: [IMG + "ov-boro-jacket.webp", IMG + "ov-sewing-hands.webp", IMG + "ov-thread-burlap.webp", IMG + "cover-hand-sewing.jpg", IMG + "cover-needle.jpg", IMG + "ov-spools-blue.webp"],
    likes: 245, shares: 34, saves: 110,
    thread: thread("post-san-1", [
      ["yugnasoto", "This is gorgeous. Did you use a sashiko needle or a regular long one?", "November 18, 2026", 14, [
        ["sanakasio", "A proper sashiko needle! It's long enough to load several stitches at once, which makes the rows straight.", "November 18, 2026", 16],
      ]],
      ["strawberrylovr67", "Saving this for when my favourite jeans finally rip.", "November 19, 2026", 7],
    ]),
  },
  {
    id: "post-thread-3", author: "threadqueen", title: "Button jar sorting day", cover: IMG + "ov-buttons-jar.webp",
    projectTitle: "Button Jar", timeSpent: "2h spent", date: "November 15, 2026",
    body: "Emptied the button jar and sorted by size and number of holes. Tip: thread matching buttons onto a safety pin so sets don't get separated again.",
    tags: [T.trinkets], gallery: [IMG + "ov-buttons-jar.webp", IMG + "ov-sewing-notions.jpg", IMG + "ov-spools-thimble.webp"],
    likes: 83, shares: 5, saves: 26,
    thread: thread("post-thread-3", [
      ["pinnedbyjo", "The safety pin trick is genius, my sets always get mixed up.", "November 15, 2026", 10],
      ["mochistitches", "Two-hole buttons are best for plushie eyes if you ever need ideas for the odd ones!", "November 16, 2026", 6],
    ]),
  },
];

POSTS.forEach((p) => { p.comments = countThread(p.thread); });

/* A post can be made from one of your drafts (`draft`) and/or keyrings
   (`keyring`). The post page then shows a button that opens it, and the
   time spent comes from the draft, which is where it's tracked. */
POSTS.forEach((p) => {
  const d = getDraft(p.draft);
  if (d) p.timeSpent = `${d.time} spent`;
});

const DEFAULT_FAVOURITES = [
  "post-harry-67", "post-mochi-1", "post-thread-1",
  "post-yugna-1", "post-patch-2", "post-thread-2",
  "post-patch-1", "post-yugna-2", "post-jo-1",
];

/* ---------- Store (favourites, likes, follows, comments added by the user) ---------- */

const Store = (() => {
  const KEY = "sewer-rats:v2";
  let state;
  try { state = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { state = null; }
  if (!state) state = { favourites: DEFAULT_FAVOURITES.slice(), liked: [], flagged: [], newComments: {} };
  state.shared = state.shared || [];
  state.following = state.following || [];
  state.userPosts = state.userPosts || [];
  state.recentSearches = state.recentSearches || [];
  state.postEdits = state.postEdits || {};     // { postId: { projectTitle, body } } for your own posts
  state.deletedPosts = state.deletedPosts || [];

  const MAX_RECENT = 6;

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
  }

  function toggleIn(list, id) {
    const arr = state[list];
    const i = arr.indexOf(id);
    if (i === -1) arr.push(id); else arr.splice(i, 1);
    save();
    return i === -1;
  }

  return {
    isFavourite: (id) => state.favourites.includes(id),
    toggleFavourite: (id) => toggleIn("favourites", id),
    favourites: () => state.favourites.slice(),
    isLiked: (id) => state.liked.includes(id),
    toggleLike: (id) => toggleIn("liked", id),
    isFlagged: (id) => state.flagged.includes(id),
    toggleFlag: (id) => toggleIn("flagged", id),
    isShared: (id) => state.shared.includes(id),
    markShared(id) { if (!state.shared.includes(id)) { state.shared.push(id); save(); } },
    isFollowing: (id) => state.following.includes(id),
    toggleFollow: (id) => toggleIn("following", id),
    /** Home moodboard searches, newest first (up to 6, no repeats). */
    recentSearches: () => state.recentSearches.slice(),
    addRecentSearch(q) {
      q = q.trim();
      if (!q) return;
      state.recentSearches = [q, ...state.recentSearches.filter((s) => s.toLowerCase() !== q.toLowerCase())].slice(0, MAX_RECENT);
      save();
    },
    removeRecentSearch(q) { state.recentSearches = state.recentSearches.filter((s) => s !== q); save(); },
    clearRecentSearches() { state.recentSearches = []; save(); },
    /** Posts made with the New Post pop-up (tags stored by label). */
    userPosts: () => state.userPosts.slice(),
    /** Saves a new post. Returns false if the browser's storage is full
        (e.g. too many large photos). */
    addPost(post) {
      state.userPosts.unshift(post);
      try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
      catch (e) { state.userPosts.shift(); return false; }
    },
    /** Edits to your own posts (title, project title, description), from the post page's ... menu. */
    postEdit: (id) => state.postEdits[id] || null,
    editPost(id, changes) { state.postEdits[id] = { ...state.postEdits[id], ...changes }; save(); },
    isDeleted: (id) => state.deletedPosts.includes(id),
    deletePost(id) {
      if (!state.deletedPosts.includes(id)) state.deletedPosts.push(id);
      state.userPosts = state.userPosts.filter((p) => p.id !== id);
      save();
    },
    commentsFor: (postId) => (state.newComments[postId] || []).slice(),
    addComment(postId, comment) {
      (state.newComments[postId] = state.newComments[postId] || []).push(comment);
      save();
    },
  };
})();

/** Turns a saved post (tags as labels) into a normal post object. */
function hydrateUserPost(p) {
  return {
    ...p,
    tags: (p.tags || []).map((label) => ALL_TAGS.find((t) => t.label === label)).filter(Boolean),
    thread: [], comments: 0,
  };
}

// Posts you made show up everywhere: Explore, My Posts, the post page.
Store.userPosts().forEach((p) => POSTS.unshift(hydrateUserPost(p)));
// ...with any edits applied, and deleted ones gone
for (let i = POSTS.length - 1; i >= 0; i--) {
  if (Store.isDeleted(POSTS[i].id)) { POSTS.splice(i, 1); continue; }
  const edit = Store.postEdit(POSTS[i].id);
  if (edit) Object.assign(POSTS[i], edit);
}

const getPost = (id) => POSTS.find((p) => p.id === id);
const getUser = (id) => USERS[id] || { name: id, handle: "@" + id, avatar: IMG + "avatar-strawberry.jpg", banner: "#8bbdff" };

/** Name + avatar to show for someone on a post or comment. The signed-in
    user appears with their profile name and picture. */
const displayUser = (id) => id === CURRENT_USER.id
  ? { name: CURRENT_USER.name, avatar: CURRENT_USER.avatar }
  : getUser(id);

function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ==========================================================================
   Draft boards and keyrings you've worked on, saved in this browser.
   - A draft board saves itself as you work (whiteboard.html), so the one you
     touched last is first on Home and in Profile → Draft Boards, finished or not.
   - Finishing a keyring (keyring.html) adds it to Profile → Keyring collection.
   - Each board / keyring can be public (default) or private.
   ========================================================================== */

/** "20 mins", "1 hr", "1.5 hrs" → minutes. */
function minutesOf(t) {
  const n = parseFloat(t) || 0;
  return /hr/.test(t || "") ? n * 60 : n;
}

/** Minutes → "20 mins", "1 hr", "1.5 hrs" (the style the cards use). */
function formatMinutes(m) {
  m = Math.max(0, Math.round(m || 0));
  if (m < 60) return `${m} min${m === 1 ? "" : "s"}`;
  const h = Math.round((m / 60) * 2) / 2; // to the nearest half hour
  return `${h} hr${h === 1 ? "" : "s"}`;
}

const Boards = (() => {
  const KEY = "sewer-rats:boards";
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* storage unavailable */ }
  s = s || {};
  s.boards = s.boards || {};         // id → { id, title, image, minutes, updatedAt, finished, objects, assets }
  s.keyrings = s.keyrings || {};     // id → { id, title, draft, cards, minutes, hue, finishedAt }
  s.visibility = s.visibility || {}; // id → "private" (public is the default)

  /** Returns false if the browser's storage is full (e.g. lots of big photos). */
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
  };

  return {
    board: (id) => s.boards[id] || null,
    saveBoard(rec) {
      s.boards[rec.id] = { ...s.boards[rec.id], ...rec, updatedAt: Date.now() };
      return save();
    },
    boards: () => Object.values(s.boards),

    keyring: (id) => s.keyrings[id] || null,
    keyrings: () => Object.values(s.keyrings),
    saveKeyring(rec) {
      s.keyrings[rec.id] = { ...s.keyrings[rec.id], ...rec, finishedAt: Date.now() };
      return save();
    },
    /** A finished keyring in the same shape as KEYRINGS (for cards and the keyring page). */
    keyringCard(id) {
      const k = s.keyrings[id];
      return k && {
        id: k.id, title: k.title, cards: k.cards, time: formatMinutes(k.minutes),
        hue: k.hue, draft: k.draft, image: keyringImage(k.id),
      };
    },

    isPrivate: (id) => s.visibility[id] === "private",
    setPrivate(id, on) {
      if (on) s.visibility[id] = "private"; else delete s.visibility[id];
      save();
    },
  };
})();

/** Every draft board for Home and Profile: the ones you've worked on (most
    recently touched first, finished or not), then the rest of the examples. */
function allDrafts() {
  const touched = Boards.boards()
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((b) => {
      const base = getDraft(b.id) || {};
      return {
        ...base,
        id: b.id,
        title: b.title || base.title || "Untitled draft board",
        image: b.image || base.image || "",
        time: formatMinutes(b.minutes),
      };
    });
  const seen = new Set(touched.map((d) => d.id));
  return [...touched, ...DRAFTS.filter((d) => !seen.has(d.id))]
    .map((d) => ({ ...d, private: Boards.isPrivate(d.id) }));
}

/** Every keyring for Profile: the ones you finished (newest first), then the examples. */
function allKeyrings() {
  const mine = Boards.keyrings()
    .sort((a, b) => b.finishedAt - a.finishedAt)
    .map((k) => Boards.keyringCard(k.id));
  return [...mine, ...KEYRINGS].map((k) => ({ ...k, private: Boards.isPrivate(k.id) }));
}

/** The keyring made from a draft board, if there is one yet. */
function keyringIdForDraft(draftId) {
  const mine = Boards.keyrings().find((k) => k.draft === draftId);
  if (mine) return mine.id;
  const theirs = OTHER_KEYRINGS.find((k) => k.draft === draftId);
  if (theirs) return theirs.id;
  const post = POSTS.find((p) => p.draft === draftId && p.keyring);
  return post ? post.keyring : null;
}

/** The draft board a keyring was made from, if known. */
function draftIdForKeyring(keyringId) {
  const mine = Boards.keyring(keyringId);
  if (mine) return mine.draft || null;
  const theirs = OTHER_KEYRINGS.find((k) => k.id === keyringId);
  if (theirs) return theirs.draft || null;
  const post = POSTS.find((p) => p.keyring === keyringId && p.draft);
  return post ? post.draft : null;
}

/** Who made a draft board / keyring: another user's id, or null if it's yours. */
function boardOwner(id) {
  const other = OTHER_DRAFTS.find((d) => d.id === id) || OTHER_KEYRINGS.find((k) => k.id === id);
  return other ? other.owner : null;
}

/** Where a post's keyring (tag) icon goes: the project's keyring, or for your
    own post made from a draft board, a deck to make that board's keyring.
    null when there's nothing to open (no icon is shown). */
function postKeyringHref(post) {
  const id = (getKeyring(post.keyring) && post.keyring) || (post.draft && keyringIdForDraft(post.draft));
  // &from=: the keyring's back button returns to this post (or the list you
  // opened it from) instead of stepping into the keyring's own edit views
  const from = `&from=${encodeURIComponent(post.id)}`;
  if (id) return ROUTES.keyring(id) + from;
  if (post.draft && post.author === CURRENT_USER.id) return `keyring.html?draft=${encodeURIComponent(post.draft)}${from}`;
  return null;
}

/* ---------- Keyring decks from draft boards ----------
   A keyring is where you look back on a project, so its cards are made from
   that project's draft board: each photo on the board becomes a card, with the
   sticky notes (in the order you wrote them) as the captions. Keycards you
   made on the board come first, as they are. Notes left over get their own card. */

const CAPTION_LINE = 36; // characters that fit on one caption line of a keycard

/** Wraps text onto a keycard's three caption lines (the last one is cut with …). */
function captionLines(text) {
  const words = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const lines = [""];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (!cur) lines[lines.length - 1] = w;
    else if ((cur + " " + w).length <= CAPTION_LINE) lines[lines.length - 1] = cur + " " + w;
    else lines.push(w);
  }
  if (lines.length > 3) {
    lines.length = 3;
    lines[2] = lines[2].slice(0, CAPTION_LINE - 1).trimEnd() + "…";
  }
  while (lines.length < 3) lines.push("");
  return lines;
}

/** A short card title from a note: "Apple patch: floral scrap…" → "Apple patch". */
function noteTitle(text, n) {
  const t = String(text || "").trim();
  const head = t.split(/[:.!?\n]| - /)[0].trim();
  if (head && head.length <= 16 && head !== t) return head;
  // Otherwise as many whole words as fit (about 16 characters, what fits on a keycard)
  let title = "";
  for (const w of (head || t).split(/\s+/).filter(Boolean)) {
    if ((title + " " + w).trim().length > 16) break;
    title = (title + " " + w).trim();
  }
  return title || (t ? t.slice(0, 15) + "…" : `Step ${n}`);
}

const dateLabel = (ms) => new Date(ms).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

/** The cards for a draft board's keyring: [{ title, date, caption: [3 lines], image, reaction }]. */
function deckFromDraft(draftId) {
  const board = Boards.board(draftId);
  const draft = getDraft(draftId);
  const assets = (board && board.assets) || {};
  const date = dateLabel(board && board.updatedAt ? board.updatedAt : Date.now());
  const photos = [];
  const notes = [];
  const deck = [];

  if (board && board.objects) {
    [...board.objects].sort((a, b) => a.id - b.id).forEach((o) => {
      if (o.type === "image" && assets[o.assetId]) photos.push(assets[o.assetId]);
      else if (o.type === "note" && o.text && o.text.trim()) notes.push(o.text.trim());
      else if (o.type === "card" && (o.title || o.caption || assets[o.imageAssetId])) {
        deck.push({
          title: o.title || "", date: o.date || date, caption: captionLines(o.caption),
          image: assets[o.imageAssetId] || null, reaction: o.reaction || "blank",
        });
      }
    });
  } else if (draft) {
    photos.push(draft.image);
    notes.push(...(draft.notes || []));
  }

  for (let i = 0; i < Math.max(photos.length, notes.length); i++) {
    const n = deck.length + 1;
    deck.push({
      title: notes[i] ? noteTitle(notes[i], n) : `Step ${n}`,
      date,
      caption: captionLines(notes[i]),
      image: photos[i] || null,
      reaction: "blank",
    });
  }
  return deck;
}
