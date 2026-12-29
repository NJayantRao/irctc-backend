import Mailgen from "mailgen";

// Configure mailgen with IRCTC product info shown in header & footer of emails
export const mailGenerator = new Mailgen({
  theme: "default",
  product: {
    name: "IRCTC",
    link: "https://www.irctc.co.in/",
  },
});
