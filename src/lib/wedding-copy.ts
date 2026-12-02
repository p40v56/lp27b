export type WeddingLocale = "fr" | "en" | "ar" | "ar-Latn";

export const weddingCopy = {
  fr: {
    signIn: "Retrouver mon invitation",
    title: "Votre invitation",
    description: "Saisissez l’adresse e-mail à laquelle vous avez reçu votre invitation.",
    email: "Votre adresse e-mail",
    send: "Recevoir mon code",
    pending: "Les accès ne sont pas encore ouverts. L’envoi des codes sera disponible après la configuration de l’adresse d’expédition.",
    close: "Fermer",
  },
  en: {
    signIn: "Return to my invitation",
    title: "Your invitation",
    description: "Enter the email address where you received your invitation.",
    email: "Your email address",
    send: "Send me a code",
    pending: "Guest access is not open yet. Codes will be available once the sender address is configured.",
    close: "Close",
  },
  ar: {
    signIn: "ارجع لدعوتي",
    title: "دعوتك",
    description: "اكتب الإيميل اللي وصلتك عليه الدعوة.",
    email: "إيميلك",
    send: "ابعتولي الرمز",
    pending: "الدخول بعده مش مفتوح. الرموز بتصير متاحة بعد تجهيز إيميل الإرسال.",
    close: "سكّر",
  },
  "ar-Latn": {
    signIn: "Erja3 la da3wte",
    title: "Da3wtak",
    description: "Ektob el email yalli wesletak 3le el da3we.",
    email: "Emailak",
    send: "Eb3atoule el code",
    pending: "El dkhoul ba3do mesh maftou7. El codes byesiro metwefrin ba3d tajhiz email el ersel.",
    close: "Sakker",
  },
} satisfies Record<WeddingLocale, Record<string, string>>;

export function localeDirection(locale: WeddingLocale) {
  return locale === "ar" ? "rtl" : "ltr";
}