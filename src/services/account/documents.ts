import legal from "./legal.json" with { type: "json" };

export const { effective, version } = legal;
export const deletionScope = legal.deletion.scope;
const deletion = [...legal.deletion.sections, ...deletionScope];
export const documents = {
  privacy: {
    title: legal.privacy.title,
    sections: [...legal.privacy.sections, ...deletion],
  },
  terms: legal.terms,
  "account-deletion": { title: legal.deletion.title, sections: deletion },
};
export const googlePolicy = "https://developers.google.com/terms/api-services-user-data-policy";
