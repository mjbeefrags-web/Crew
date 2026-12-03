/** Map room destinations to shop destinations. Keep art/animation; change routing + commerce. */
export const ROOM_TO_SHOP = {
  "room.home": "/",
  "room.exit": "/shop",
  "room.drops": "/drops",
  "room.room": "/drops/psychedelic-minds",
  "room.product": (slug: string) => `/products/${slug}`,
  "room.piece": (pieceId: string) => `/products/${pieceId}`,
  "room.cart": "/cart",
  "room.checkout": "/checkout",
  "room.shopAll": "/shop",
  "room.addToBag": "add-to-bag", // useCommerceStore.addCartLine
  "room.exitToShop": "/shop",
} as const;

/** Preserve art data while retargeting commerce. */
export const KEEP_AS_IS = [
  "psychedelicPieces",
  "psychedelicProducts",
  "psychedelicThumb",
  "worldCollections",
  "dropColorways",
  "piece.artwork",
  "piece.photo",
  "piece.accent",
  "piece.world",
  "PsychedelicField",
  "DropObjectStage",
  "ImmersiveHoodieStage",
  "HoodieViewer",
  "RinneganPortal",
  "SacredSigil",
  "SacredRing",
  "V2Cosmos",
  "V2BlackHole",
  "V2Doors",
  "ExperienceLayer",
  "WorldTransitionOverlay",
  "V2Loading",
  "V2WaitingRoom",
  "styles",
  "public assets",
] as const;
