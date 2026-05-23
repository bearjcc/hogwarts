const IMAGE_BASE = '/images';

export function cardImageUrl(imagePath: string): string {
  if (imagePath.startsWith('http') || imagePath.startsWith('/')) return imagePath;
  return `${IMAGE_BASE}/${imagePath}`;
}

export function cardImageFromId(cardId: string, image?: string): string {
  return cardImageUrl(image ?? `starters/${cardId}.jpg`);
}
