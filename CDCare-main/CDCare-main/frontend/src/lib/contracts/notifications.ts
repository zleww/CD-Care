// In-app notifications for the signed-in user (any role). Templates
// are codes; screens choose the words (DRAFT copy, OD-25).

export type NotificationView = {
  id: string;
  template: string;
  applicationId: string | null;
  createdAt: string;
  readAt: string | null;
};

export type NotificationList = {
  items: NotificationView[];
  unread: number;
};
