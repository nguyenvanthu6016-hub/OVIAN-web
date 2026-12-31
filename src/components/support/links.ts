/** Kept apart from the support card so client components can link to a chat without its markup. */
export interface SupportChannels {
  zaloPhone?: string;
  messengerPageId?: string;
}

/** Zalo opens by phone number; the link wants digits only. */
export const zaloHref = (phone: string) => `https://zalo.me/${phone.replace(/\D/g, "")}`;

/**
 * Messenger, by the only route Meta still supports. The embeddable chat bubble (the Customer
 * Chat Plugin) was shut off in May 2024 and its old snippets render nothing, so a visitor is
 * sent to the Messenger app on a phone, or messenger.com on a desktop.
 */
export const messengerHref = (pageId: string) => `https://m.me/${pageId.replace(/\D/g, "")}`;
