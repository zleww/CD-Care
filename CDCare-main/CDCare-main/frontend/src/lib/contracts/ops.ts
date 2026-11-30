// Contracts for the Ops console itself: who is signed in, and which
// reviewers an ops admin can assign. Ops staff only.

export type OpsSessionView = {
  userId: string;
  displayName: string;
  isAdmin: boolean;
  isReviewer: boolean;
  // The ops admin permission that allows asking for a case grant
  // (D-09). It never opens files by itself.
  canRequestFileAccess: boolean;
};

export type ReviewerOption = {
  userId: string;
  displayName: string;
};
