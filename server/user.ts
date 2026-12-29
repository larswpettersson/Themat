/**
 * Vem som är inloggad. Inloggning saknas: alla är samma testanvändare. Det här är
 * det enda stället som bestämmer det, och klienten kan inte skicka ett eget id.
 */
export const currentUser = (): string => "test-user";
