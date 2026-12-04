/* ==========================================================================
   Page routes, kept in one place.
   Draft and Keyring pages are built by a teammate. When their pages are
   merged in, update the paths below and every link in the app follows.
   ========================================================================== */

const ROUTES = {
  home: "index.html",
  explore: "explore.html",
  profile: "profile.html",
  post: (id) => `post.html?id=${encodeURIComponent(id)}`,
  // Someone's profile. Your own name links to your own profile.
  user: (id) => (id === CURRENT_USER.id ? "profile.html" : `profile.html?user=${encodeURIComponent(id)}`),

  // ---- Teammate pages (connect later) ----
  drafts: "whiteboard.html",                                     // side nav "Draft" (teammate's whiteboard)
  draft: (id) => `whiteboard.html?id=${encodeURIComponent(id)}`, // a made draft board
  newDraft: "whiteboard.html",                                   // Home "New Draft Board": a blank board
  keyring: (id) => `keyring.html?id=${encodeURIComponent(id)}`,  // a single keyring
};
