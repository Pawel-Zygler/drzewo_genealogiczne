// Two card variants to compare (pick with ?karty= in the link; the rest of the address stays):
//   zdjecie (default): small photo or silhouette at the top of the card, full name under it.
//   imie: no picture unless there is a real photo; the first name is the card's headline.
export type CardVariant = 'zdjecie' | 'imie';
export const cardVariant = (): CardVariant =>
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('karty') === 'imie' ? 'imie' : 'zdjecie';
export const CARD_VARIANT: CardVariant = cardVariant();

/** Height of the card's top band (picture or first name); family lines meet the card at its middle. */
export const CARD_HEAD = CARD_VARIANT === 'imie' ? 38 : 56;
