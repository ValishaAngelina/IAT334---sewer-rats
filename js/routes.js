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
  drafts: "drafts.html",                                         // side nav "Draft"
  draft: (id) => `draft.html?id=${encodeURIComponent(id)}`,      // a single draft moodboard
  newDraft: "draft-new.html",                                    // Home "New" button: start a new draft
  keyring: (id) => `keyring.html?id=${encodeURIComponent(id)}`,  // a single keyring
};
