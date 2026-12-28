/**
 * Curated phrase bank — high-quality rebus answer candidates.
 * Seeds invention; answers must still be fresh vs recent catalog.
 */

import type { TechniqueId } from "../technique-library";
import { resolveCuratedPictogram } from "../visual/curated-pictograms";
import type { AnswerSeedVisualCue, AnswerSeedVisualCueRole, PhraseBankEntry } from "./types";

const catalogCue = (
  concept: string,
  role: AnswerSeedVisualCueRole = "word-part"
): AnswerSeedVisualCue => ({ kind: "catalog", concept, role });

const textCue = (
  content: string,
  role: AnswerSeedVisualCueRole = "word-part"
): AnswerSeedVisualCue => ({ kind: "text", content, role });

const operatorCue = (symbol: string): AnswerSeedVisualCue => ({
  kind: "operator",
  symbol,
  role: "structural-anchor",
});

export const PHRASE_BANK: readonly PhraseBankEntry[] = [
  // Compounds
  {
    answer: "sunflower",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    visualCues: [catalogCue("sun"), catalogCue("flower")],
    overused: true,
  },
  {
    answer: "moonlight",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "multi_emoji_compound"],
    visualCues: [catalogCue("moon"), catalogCue("lightbulb")],
  },
  {
    answer: "butterfly",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound"],
    visualCues: [textCue("BUTTER"), textCue("FLY")],
  },
  {
    answer: "firefly",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "multi_emoji_compound"],
    visualCues: [catalogCue("fire"), textCue("FLY")],
  },
  {
    answer: "rainbow",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "basic_positional"],
    visualCues: [textCue("RAIN"), textCue("BOW")],
  },
  {
    answer: "bookmark",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "idiom_as_picture"],
    visualCues: [catalogCue("book"), textCue("MARK")],
  },
  {
    answer: "hotdog",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "false_lead_visual"],
    visualCues: [textCue("HOT"), catalogCue("dog")],
  },
  {
    answer: "skylight",
    category: "compound",
    difficultyHint: 6,
    techniqueAffinity: ["simple_compound", "positional_phrase"],
    visualCues: [textCue("SKY"), catalogCue("lightbulb")],
  },
  {
    answer: "handshake",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "idiom_as_picture"],
    visualCues: [catalogCue("hand"), textCue("SHAKE")],
  },
  {
    answer: "waterfall",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "basic_positional"],
    visualCues: [textCue("WATER"), textCue("FALL")],
  },
  {
    answer: "flowerpot",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "flower + pot",
    visualCues: [catalogCue("flower"), catalogCue("cooking-pot")],
  },
  {
    answer: "houseboat",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "house + boat",
    visualCues: [catalogCue("house"), catalogCue("boat")],
  },
  {
    answer: "starfish",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "star + fish",
    visualCues: [catalogCue("star"), catalogCue("fish")],
  },
  {
    answer: "seashell",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "sea + shell",
    visualCues: [textCue("SEA"), textCue("SHELL")],
  },
  {
    answer: "cupcake",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "cup + cake",
    visualCues: [textCue("CUP"), textCue("CAKE")],
  },
  {
    answer: "dogfish",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "dog + fish",
    visualCues: [catalogCue("dog"), catalogCue("fish")],
  },
  {
    answer: "musicbox",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "music + box",
    visualCues: [catalogCue("music"), textCue("BOX")],
  },
  {
    answer: "firehouse",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "fire + house",
    visualCues: [catalogCue("fire"), catalogCue("house")],
  },
  {
    answer: "coffeehouse",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "coffee + house",
    visualCues: [textCue("COFFEE"), catalogCue("house")],
  },
  {
    answer: "flowerbox",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "flower + box",
    visualCues: [catalogCue("flower"), textCue("BOX")],
  },
  {
    answer: "fishcake",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    notes: "fish + cake",
    visualCues: [catalogCue("fish"), textCue("CAKE")],
  },

  // Phonetic
  {
    answer: "before",
    category: "phonetic",
    difficultyHint: 5,
    techniqueAffinity: ["obvious_emoji_sum", "single_homophone"],
    notes: "bee + four",
    visualCues: [textCue("BEE", "phonetic-anchor"), textCue("FOUR", "phonetic-anchor")],
    overused: true,
  },
  {
    answer: "belief",
    category: "phonetic",
    difficultyHint: 6,
    techniqueAffinity: ["nested_homophone", "multi_layer_phonetic"],
    notes: "bee + leaf",
    visualCues: [textCue("B", "phonetic-anchor"), catalogCue("leaf", "phonetic-anchor")],
    overused: true,
  },
  {
    answer: "season",
    category: "phonetic",
    difficultyHint: 6,
    techniqueAffinity: ["nested_homophone", "multi_layer_phonetic"],
    notes: "sea + son",
    visualCues: [textCue("SEA", "phonetic-anchor"), textCue("SON", "phonetic-anchor")],
  },
  {
    answer: "ice cream",
    category: "phonetic",
    difficultyHint: 5,
    techniqueAffinity: ["single_homophone", "idiom_as_picture"],
    notes: "I scream",
    visualCues: [catalogCue("snowflake", "phonetic-anchor"), textCue("CREAM")],
  },
  {
    answer: "see you later",
    category: "phonetic",
    difficultyHint: 6,
    techniqueAffinity: ["multi_layer_phonetic", "idiom_as_picture"],
    notes: "eye + U + later",
    visualCues: [
      catalogCue("eye", "phonetic-anchor"),
      textCue("U", "phonetic-anchor"),
      catalogCue("clock", "semantic-anchor"),
    ],
  },
  {
    answer: "forgive",
    category: "phonetic",
    difficultyHint: 7,
    techniqueAffinity: ["nested_homophone", "multi_layer_phonetic"],
    notes: "four + give / for + give",
    visualCues: [textCue("FOUR", "phonetic-anchor"), catalogCue("gift", "phonetic-anchor")],
  },
  {
    answer: "knight",
    category: "phonetic",
    difficultyHint: 5,
    techniqueAffinity: ["single_homophone"],
    notes: "night / knight",
    visualCues: [catalogCue("sword", "semantic-anchor"), textCue("NIGHT", "phonetic-anchor")],
  },
  {
    answer: "flower",
    category: "phonetic",
    difficultyHint: 5,
    techniqueAffinity: ["single_homophone"],
    notes: "flour / flower",
    visualCues: [catalogCue("wheat", "phonetic-anchor"), textCue("FLOUR", "phonetic-anchor")],
  },
  {
    answer: "pair",
    category: "phonetic",
    difficultyHint: 5,
    techniqueAffinity: ["single_homophone"],
    notes: "pear / pair",
    visualCues: [textCue("PEAR", "phonetic-anchor")],
  },

  // Positional / spatial
  {
    answer: "reading between the lines",
    category: "positional",
    difficultyHint: 6,
    techniqueAffinity: ["positional_phrase", "spatial_preposition_play"],
    visualCues: [
      catalogCue("book", "semantic-anchor"),
      textCue("BETWEEN", "structural-anchor"),
      textCue("LINES", "word-part"),
    ],
    overused: true,
  },
  {
    answer: "mind over matter",
    category: "positional",
    difficultyHint: 6,
    techniqueAffinity: ["math_symbol_wordplay", "positional_phrase"],
    visualCues: [
      catalogCue("brain", "semantic-anchor"),
      textCue("OVER", "structural-anchor"),
      textCue("MATTER"),
    ],
  },
  {
    answer: "head over heels",
    category: "positional",
    difficultyHint: 7,
    techniqueAffinity: ["positional_phrase", "spatial_preposition_play"],
    visualCues: [
      textCue("HEAD", "semantic-anchor"),
      textCue("OVER", "structural-anchor"),
      catalogCue("footprints", "semantic-anchor"),
    ],
  },
  {
    answer: "down to earth",
    category: "positional",
    difficultyHint: 6,
    techniqueAffinity: ["basic_positional", "spatial_preposition_play"],
    visualCues: [
      textCue("DOWN", "structural-anchor"),
      textCue("TO"),
      catalogCue("globe", "semantic-anchor"),
    ],
  },
  {
    answer: "up in the air",
    category: "positional",
    difficultyHint: 5,
    techniqueAffinity: ["basic_positional", "idiom_as_picture"],
    visualCues: [
      textCue("UP", "structural-anchor"),
      textCue("IN", "structural-anchor"),
      textCue("AIR"),
    ],
  },
  {
    answer: "on cloud nine",
    category: "positional",
    difficultyHint: 6,
    techniqueAffinity: ["positional_phrase", "idiom_as_picture"],
    visualCues: [textCue("ON", "structural-anchor"), textCue("NINE"), textCue("CLOUD")],
  },
  {
    answer: "under the weather",
    category: "positional",
    difficultyHint: 6,
    techniqueAffinity: ["spatial_preposition_play", "idiom_as_picture"],
    visualCues: [textCue("UNDER", "structural-anchor"), catalogCue("rain", "semantic-anchor")],
  },
  {
    answer: "beside the point",
    category: "positional",
    difficultyHint: 7,
    techniqueAffinity: ["spatial_preposition_play", "false_lead_visual"],
    visualCues: [textCue("BESIDE", "structural-anchor"), textCue("POINT")],
  },
  {
    answer: "crossroads",
    category: "positional",
    difficultyHint: 5,
    techniqueAffinity: ["basic_positional", "simple_compound"],
    visualCues: [textCue("CROSS"), textCue("ROADS")],
  },

  // Idioms
  {
    answer: "piece of cake",
    category: "idiom",
    difficultyHint: 4,
    techniqueAffinity: ["idiom_as_picture", "simple_compound"],
    visualCues: [textCue("PIECE"), textCue("CAKE")],
    overused: true,
  },
  {
    answer: "spill the beans",
    category: "idiom",
    difficultyHint: 5,
    techniqueAffinity: ["idiom_as_picture"],
    visualCues: [textCue("WATER", "semantic-anchor"), textCue("SPILL"), textCue("BEANS")],
  },
  {
    answer: "break the ice",
    category: "idiom",
    difficultyHint: 5,
    techniqueAffinity: ["idiom_as_picture"],
    visualCues: [catalogCue("snowflake", "semantic-anchor"), textCue("BREAK"), textCue("THE")],
  },
  {
    answer: "hit the nail on the head",
    category: "idiom",
    difficultyHint: 7,
    techniqueAffinity: ["idiom_as_picture", "triple_layer_composition"],
    visualCues: [catalogCue("hammer", "semantic-anchor"), textCue("NAIL"), textCue("HEAD")],
  },
  {
    answer: "barking up the wrong tree",
    category: "idiom",
    difficultyHint: 7,
    techniqueAffinity: ["rare_but_fair_idiom", "false_lead_visual"],
    visualCues: [
      catalogCue("dog", "semantic-anchor"),
      textCue("UP", "structural-anchor"),
      catalogCue("tree"),
    ],
  },
  {
    answer: "once in a blue moon",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["idiom_as_picture", "multi_emoji_compound"],
    visualCues: [textCue("ONCE"), textCue("BLUE"), catalogCue("moon", "semantic-anchor")],
    overused: true,
  },
  {
    answer: "cost an arm and a leg",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["idiom_as_picture", "multi_emoji_compound"],
    visualCues: [
      textCue("COST"),
      catalogCue("hand", "semantic-anchor"),
      catalogCue("footprints", "semantic-anchor"),
    ],
  },
  {
    answer: "let the cat out of the bag",
    category: "idiom",
    difficultyHint: 7,
    techniqueAffinity: ["idiom_as_picture", "false_lead_visual"],
    visualCues: [
      textCue("LET", "structural-anchor"),
      catalogCue("cat", "semantic-anchor"),
      textCue("OUT", "structural-anchor"),
      textCue("BAG"),
    ],
  },
  {
    answer: "the ball is in your court",
    category: "idiom",
    difficultyHint: 7,
    techniqueAffinity: ["rare_but_fair_idiom", "idiom_as_picture"],
    visualCues: [textCue("BALL"), textCue("COURT"), textCue("IN", "structural-anchor")],
  },
  {
    answer: "bite the bullet",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["idiom_as_picture"],
    visualCues: [textCue("BITE"), textCue("BULLET")],
  },
  {
    answer: "cold shoulder",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["idiom_as_picture", "size_or_case_semantics"],
    visualCues: [catalogCue("snowflake", "semantic-anchor"), textCue("SHOULDER")],
  },
  {
    answer: "silver lining",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["idiom_as_picture", "multi_emoji_compound"],
    visualCues: [catalogCue("diamond", "semantic-anchor"), textCue("LINING")],
  },

  // Typography / size
  {
    answer: "big deal",
    category: "typography",
    difficultyHint: 5,
    techniqueAffinity: ["size_or_case_semantics"],
    visualCues: [textCue("BIG"), textCue("DEAL")],
    overused: true,
  },
  {
    answer: "small talk",
    category: "typography",
    difficultyHint: 5,
    techniqueAffinity: ["size_or_case_semantics"],
    visualCues: [textCue("SMALL"), textCue("TALK")],
  },
  {
    answer: "long shot",
    category: "typography",
    difficultyHint: 6,
    techniqueAffinity: ["size_or_case_semantics", "idiom_as_picture"],
    visualCues: [textCue("LONG"), catalogCue("camera", "semantic-anchor")],
  },
  {
    answer: "mixed feelings",
    category: "typography",
    difficultyHint: 7,
    techniqueAffinity: ["size_or_case_semantics", "false_lead_visual"],
    visualCues: [textCue("MIXED", "structural-anchor"), catalogCue("heart", "semantic-anchor")],
  },
  {
    answer: "growing concern",
    category: "typography",
    difficultyHint: 7,
    techniqueAffinity: ["size_or_case_semantics", "triple_layer_composition"],
    visualCues: [catalogCue("sprout", "structural-anchor"), textCue("CONCERN")],
  },

  // Math / operators
  {
    answer: "times square",
    category: "math",
    difficultyHint: 6,
    techniqueAffinity: ["math_symbol_wordplay"],
    visualCues: [operatorCue("×"), textCue("SQUARE")],
  },
  {
    answer: "split second",
    category: "math",
    difficultyHint: 7,
    techniqueAffinity: ["math_symbol_wordplay", "size_or_case_semantics"],
    visualCues: [catalogCue("scissors", "structural-anchor"), textCue("SECOND")],
  },
  {
    answer: "countdown",
    category: "math",
    difficultyHint: 5,
    techniqueAffinity: ["math_symbol_wordplay", "basic_positional"],
    visualCues: [textCue("COUNT"), textCue("DOWN", "structural-anchor")],
  },

  // Cultural / twist
  {
    answer: "jack of all trades",
    category: "cultural",
    difficultyHint: 8,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "rare_but_fair_idiom"],
    visualCues: [
      textCue("JACK"),
      textCue("ALL"),
      catalogCue("wrench", "semantic-anchor"),
      textCue("TRADES"),
    ],
  },
  {
    answer: "pandora's box",
    category: "cultural",
    difficultyHint: 7,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "idiom_as_picture"],
    visualCues: [textCue("PANDORA"), textCue("BOX")],
  },
  {
    answer: "trojan horse",
    category: "cultural",
    difficultyHint: 7,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "false_lead_visual"],
    visualCues: [textCue("TROJAN"), textCue("HORSE")],
  },
  {
    answer: "achilles heel",
    category: "cultural",
    difficultyHint: 7,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist"],
    visualCues: [textCue("ACHILLES"), catalogCue("footprints", "semantic-anchor")],
  },
  {
    answer: "catch-22",
    category: "cultural",
    difficultyHint: 8,
    techniqueAffinity: ["recursive_visual_pun", "cultural_common_knowledge_plus_twist"],
    visualCues: [textCue("CATCH"), textCue("22")],
  },

  // Evil / impossible lean
  {
    answer: "history repeating itself",
    category: "meta",
    difficultyHint: 8,
    techniqueAffinity: ["recursive_visual_pun", "triple_layer_composition"],
    visualCues: [
      catalogCue("book", "semantic-anchor"),
      textCue("HISTORY"),
      textCue("REPEAT", "structural-anchor"),
    ],
  },
  {
    answer: "a blessing in disguise",
    category: "idiom",
    difficultyHint: 8,
    techniqueAffinity: ["rare_but_fair_idiom", "false_lead_visual"],
    visualCues: [catalogCue("gift", "semantic-anchor"), textCue("DISGUISE", "structural-anchor")],
  },
  {
    answer: "the tip of the iceberg",
    category: "idiom",
    difficultyHint: 7,
    techniqueAffinity: ["idiom_as_picture", "spatial_preposition_play"],
    visualCues: [textCue("TIP", "structural-anchor"), catalogCue("snowflake", "semantic-anchor")],
  },
  {
    answer: "walking on eggshells",
    category: "idiom",
    difficultyHint: 7,
    techniqueAffinity: ["idiom_as_picture", "multi_layer_phonetic"],
    visualCues: [catalogCue("footprints", "semantic-anchor"), catalogCue("egg"), textCue("SHELLS")],
  },
  {
    answer: "elephant in the room",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["idiom_as_picture", "positional_phrase"],
    visualCues: [textCue("ELEPHANT", "semantic-anchor"), textCue("ROOM", "structural-anchor")],
  },
  {
    answer: "needle in a haystack",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["idiom_as_picture", "false_lead_visual"],
    visualCues: [textCue("NEEDLE", "semantic-anchor"), catalogCue("wheat", "semantic-anchor")],
  },
  {
    answer: "two peas in a pod",
    category: "idiom",
    difficultyHint: 5,
    techniqueAffinity: ["idiom_as_picture", "multi_emoji_compound"],
    visualCues: [textCue("TWO"), textCue("PEAS"), textCue("POD")],
  },
  {
    answer: "back to square one",
    category: "idiom",
    difficultyHint: 7,
    techniqueAffinity: ["math_symbol_wordplay", "positional_phrase"],
    visualCues: [textCue("BACK", "structural-anchor"), textCue("SQUARE"), textCue("ONE")],
  },
  {
    answer: "out of the blue",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["spatial_preposition_play", "idiom_as_picture"],
    visualCues: [textCue("OUT", "structural-anchor"), textCue("BLUE")],
  },
  {
    answer: "in the same boat",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["positional_phrase", "idiom_as_picture"],
    visualCues: [textCue("SAME", "structural-anchor"), catalogCue("boat", "semantic-anchor")],
  },

  // --- Expansion: math / typography / cultural / false-lead / compounds ---
  {
    answer: "two left feet",
    category: "math",
    difficultyHint: 6,
    techniqueAffinity: ["math_symbol_wordplay", "idiom_as_picture"],
    visualCues: [textCue("2"), textCue("LEFT"), catalogCue("footprints", "semantic-anchor")],
  },
  {
    answer: "six of one half dozen of the other",
    category: "math",
    difficultyHint: 8,
    techniqueAffinity: ["math_symbol_wordplay", "rare_but_fair_idiom"],
    visualCues: [textCue("6"), operatorCue("="), textCue("HALF DOZEN")],
  },
  {
    answer: "zero hour",
    category: "math",
    difficultyHint: 5,
    techniqueAffinity: ["math_symbol_wordplay", "simple_compound"],
    visualCues: [textCue("0"), catalogCue("clock", "semantic-anchor")],
  },
  {
    answer: "plus one",
    category: "math",
    difficultyHint: 4,
    techniqueAffinity: ["math_symbol_wordplay"],
    visualCues: [operatorCue("+"), textCue("ONE")],
  },
  {
    answer: "little by little",
    category: "typography",
    difficultyHint: 6,
    techniqueAffinity: ["size_or_case_semantics", "positional_phrase"],
    visualCues: [textCue("LITTLE"), textCue("BY"), textCue("LITTLE")],
  },
  {
    answer: "mixed feelings",
    category: "typography",
    difficultyHint: 6,
    techniqueAffinity: ["size_or_case_semantics", "idiom_as_picture"],
    visualCues: [textCue("FeElInGs"), catalogCue("heart", "semantic-anchor")],
  },
  {
    answer: "small talk",
    category: "typography",
    difficultyHint: 5,
    techniqueAffinity: ["size_or_case_semantics", "simple_compound"],
    visualCues: [textCue("TALK")],
  },
  {
    answer: "capital idea",
    category: "typography",
    difficultyHint: 5,
    techniqueAffinity: ["size_or_case_semantics"],
    visualCues: [textCue("IDEA")],
  },
  {
    answer: "fine print",
    category: "typography",
    difficultyHint: 5,
    techniqueAffinity: ["size_or_case_semantics", "idiom_as_picture"],
    visualCues: [textCue("PRINT")],
  },
  {
    answer: "through the grapevine",
    category: "cultural",
    difficultyHint: 7,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "spatial_preposition_play"],
    notes: "text THROUGH + leaf stand-in for grapevine",
    visualCues: [
      textCue("THROUGH", "structural-anchor"),
      catalogCue("leaf", "semantic-anchor"),
      textCue("VINE"),
    ],
  },
  {
    answer: "on cloud nine",
    category: "cultural",
    difficultyHint: 5,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "spatial_preposition_play"],
    visualCues: [textCue("ON", "structural-anchor"), textCue("CLOUD"), textCue("9")],
  },
  {
    answer: "hit the hay",
    category: "cultural",
    difficultyHint: 5,
    techniqueAffinity: ["idiom_as_picture", "cultural_common_knowledge_plus_twist"],
    visualCues: [textCue("HIT"), catalogCue("wheat", "semantic-anchor")],
  },
  {
    answer: "face the music",
    category: "cultural",
    difficultyHint: 6,
    techniqueAffinity: ["idiom_as_picture", "cultural_common_knowledge_plus_twist"],
    visualCues: [textCue("FACE"), catalogCue("music", "semantic-anchor")],
  },
  {
    answer: "star struck",
    category: "cultural",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "idiom_as_picture"],
    visualCues: [catalogCue("star"), textCue("STRUCK")],
  },
  {
    answer: "dog eat dog",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["false_lead_visual", "idiom_as_picture"],
    visualCues: [catalogCue("dog"), textCue("EAT"), catalogCue("dog")],
  },
  {
    answer: "cat got your tongue",
    category: "idiom",
    difficultyHint: 7,
    techniqueAffinity: ["false_lead_visual", "idiom_as_picture"],
    visualCues: [catalogCue("cat"), textCue("TONGUE")],
  },
  {
    answer: "elephant in the room",
    category: "idiom",
    difficultyHint: 6,
    techniqueAffinity: ["false_lead_visual", "positional_phrase"],
    visualCues: [
      textCue("ELEPHANT"),
      textCue("IN", "structural-anchor"),
      catalogCue("house", "semantic-anchor"),
    ],
  },
  {
    answer: "fish out of water",
    category: "idiom",
    difficultyHint: 5,
    techniqueAffinity: ["spatial_preposition_play", "idiom_as_picture"],
    visualCues: [catalogCue("fish"), textCue("OUT", "structural-anchor"), textCue("WATER")],
  },
  {
    answer: "head over heels",
    category: "positional",
    difficultyHint: 5,
    techniqueAffinity: ["basic_positional", "positional_phrase"],
    visualCues: [textCue("HEAD"), textCue("HEELS")],
  },
  {
    answer: "mind over matter",
    category: "positional",
    difficultyHint: 6,
    techniqueAffinity: ["basic_positional", "positional_phrase"],
    visualCues: [catalogCue("brain", "semantic-anchor"), textCue("MATTER")],
  },
  {
    answer: "water under the bridge",
    category: "positional",
    difficultyHint: 6,
    techniqueAffinity: ["spatial_preposition_play", "positional_phrase"],
    visualCues: [textCue("WATER"), textCue("UNDER", "structural-anchor"), textCue("BRIDGE")],
  },
  {
    answer: "crossroads",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "multi_emoji_compound"],
    visualCues: [textCue("CROSS"), catalogCue("map", "semantic-anchor")],
  },
  {
    answer: "doorbell",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    visualCues: [catalogCue("door"), catalogCue("bell")],
  },
  {
    answer: "firetruck",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    visualCues: [catalogCue("fire"), catalogCue("truck")],
  },
  {
    answer: "moonwalk",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "multi_emoji_compound"],
    visualCues: [catalogCue("moon"), catalogCue("footprints")],
  },
  {
    answer: "raincoat",
    category: "compound",
    difficultyHint: 4,
    techniqueAffinity: ["simple_compound", "obvious_emoji_sum"],
    visualCues: [catalogCue("umbrella", "semantic-anchor"), catalogCue("shirt")],
  },
  {
    answer: "trophy case",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "idiom_as_picture"],
    visualCues: [catalogCue("trophy"), textCue("CASE")],
  },
  {
    answer: "brainwash",
    category: "compound",
    difficultyHint: 6,
    techniqueAffinity: ["simple_compound", "false_lead_visual"],
    visualCues: [catalogCue("brain"), textCue("WATER")],
  },
  {
    answer: "earworm",
    category: "compound",
    difficultyHint: 6,
    techniqueAffinity: ["simple_compound", "nested_homophone"],
    visualCues: [catalogCue("ear"), catalogCue("bug", "semantic-anchor")],
  },
  {
    answer: "night owl",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "idiom_as_picture"],
    visualCues: [catalogCue("moon", "semantic-anchor"), catalogCue("bird", "semantic-anchor")],
  },
  {
    answer: "copycat",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["simple_compound", "false_lead_visual"],
    visualCues: [catalogCue("newspaper", "semantic-anchor"), catalogCue("cat")],
  },
  {
    answer: "checkpoint",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["math_symbol_wordplay", "simple_compound"],
    visualCues: [operatorCue("✓"), textCue("POINT")],
  },
  {
    answer: "countdown",
    category: "compound",
    difficultyHint: 5,
    techniqueAffinity: ["math_symbol_wordplay", "basic_positional"],
    visualCues: [textCue("3"), textCue("2"), textCue("1")],
  },
  {
    answer: "see eye to eye",
    category: "phonetic",
    difficultyHint: 6,
    techniqueAffinity: ["multi_layer_phonetic", "idiom_as_picture"],
    visualCues: [
      catalogCue("eye", "phonetic-anchor"),
      textCue("TO", "structural-anchor"),
      catalogCue("eye", "phonetic-anchor"),
    ],
  },
  {
    answer: "wait and see",
    category: "phonetic",
    difficultyHint: 5,
    techniqueAffinity: ["multi_layer_phonetic", "idiom_as_picture"],
    visualCues: [
      catalogCue("hourglass", "semantic-anchor"),
      operatorCue("+"),
      catalogCue("eye", "phonetic-anchor"),
    ],
  },
  // Layered daily inspirations. Eve must still design a legible board and
  // pass independent blind solving, critique and publication checks.
  {
    answer: "back to back",
    category: "position",
    difficultyHint: 8,
    techniqueAffinity: ["recursive_visual_pun", "triple_layer_composition"],
    visualCues: [
      textCue("KCAB", "structural-anchor"),
      textCue("2", "structural-anchor"),
      textCue("BACK", "structural-anchor"),
    ],
    notes:
      "Read the reversed word first, then use the central numeral as a sound joining the two directions.",
  },
  {
    answer: "turn back time",
    category: "time",
    difficultyHint: 8,
    techniqueAffinity: ["triple_layer_composition", "recursive_visual_pun"],
    visualCues: [
      textCue("EMIT", "structural-anchor"),
      catalogCue("clock", "semantic-anchor"),
      textCue("12", "structural-anchor"),
      textCue("11", "structural-anchor"),
      textCue("10", "structural-anchor"),
    ],
    notes:
      "Make the falling hour sequence tell the player which way to read the letters. Neither cue should work alone.",
  },
  {
    answer: "a step in the right direction",
    category: "movement",
    difficultyHint: 8,
    techniqueAffinity: ["rare_but_fair_idiom", "triple_layer_composition"],
    visualCues: [
      textCue("L", "structural-anchor"),
      textCue("R", "structural-anchor"),
      textCue("STEP", "structural-anchor"),
      textCue("L", "structural-anchor"),
      textCue("R", "structural-anchor"),
    ],
    notes:
      "Replace one right footprint in a left-right sequence with the word STEP. Its position must explain the direction.",
  },
  {
    answer: "the last straw",
    category: "idiom",
    difficultyHint: 8,
    techniqueAffinity: ["rare_but_fair_idiom", "cultural_common_knowledge_plus_twist"],
    visualCues: [
      textCue("1", "structural-anchor"),
      textCue("2", "structural-anchor"),
      textCue("3", "structural-anchor"),
      textCue("STRAW", "structural-anchor"),
      textCue("4", "structural-anchor"),
    ],
    notes:
      "Use one broken final member of a counted set to distinguish a breaking point from an ordinary drinking straw.",
  },
  {
    answer: "a stitch in time saves nine",
    category: "sayings",
    difficultyHint: 9,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "triple_layer_composition"],
    visualCues: [
      textCue("TI", "structural-anchor"),
      textCue("X", "structural-anchor"),
      textCue("ME", "structural-anchor"),
      textCue("8", "structural-anchor"),
      textCue("9", "structural-anchor"),
      textCue("10", "structural-anchor"),
    ],
    notes:
      "Use a cross-stitch to repair a split word, then link that repair to the intact middle numeral in a sequence.",
  },
  {
    answer: "the writing is on the wall",
    category: "sayings",
    difficultyHint: 8,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "rare_but_fair_idiom"],
    visualCues: [
      textCue("BRICK", "structural-anchor"),
      textCue("BRICK", "structural-anchor"),
      textCue("INK", "structural-anchor"),
      textCue("BRICK", "structural-anchor"),
      textCue("BRICK", "structural-anchor"),
    ],
    notes:
      "Build a readable masonry pattern from words. One inked inscription displaces a brick rather than naming the surface.",
  },
  {
    answer: "one step forward two steps back",
    category: "movement",
    difficultyHint: 9,
    techniqueAffinity: ["triple_layer_composition", "recursive_visual_pun"],
    visualCues: [
      textCue("STEP", "structural-anchor"),
      textCue("PETS", "structural-anchor"),
      textCue("PETS", "structural-anchor"),
      textCue("1", "structural-anchor"),
      textCue("2", "structural-anchor"),
    ],
    notes:
      "The animal decoy becomes a movement only after reversal. Contrast one forward word with the two reversed copies.",
  },
  {
    answer: "two sides of the same coin",
    category: "perspective",
    difficultyHint: 8,
    techniqueAffinity: ["rare_but_fair_idiom", "triple_layer_composition"],
    visualCues: [
      textCue("HEADS", "structural-anchor"),
      textCue("1", "structural-anchor"),
      textCue("TAILS", "structural-anchor"),
      textCue("1", "structural-anchor"),
      textCue("2", "structural-anchor"),
    ],
    notes:
      "Make a matching denomination link two apparently different outcomes; their positions supply the sides.",
  },
  {
    answer: "what goes around comes around",
    category: "sayings",
    difficultyHint: 9,
    techniqueAffinity: ["recursive_visual_pun", "cultural_common_knowledge_plus_twist"],
    visualCues: [
      textCue("WHAT", "structural-anchor"),
      textCue("GOES", "structural-anchor"),
      textCue("WHAT", "structural-anchor"),
      textCue("COMES", "structural-anchor"),
      textCue("WHAT", "structural-anchor"),
    ],
    notes:
      "Use a repeated point of departure and a returning word path. Reading straight across must miss the return.",
  },
  {
    answer: "read between the lines",
    category: "position",
    difficultyHint: 8,
    techniqueAffinity: ["triple_layer_composition", "rare_but_fair_idiom"],
    visualCues: [
      textCue("LINE", "structural-anchor"),
      textCue("R", "structural-anchor"),
      textCue("E", "structural-anchor"),
      textCue("A", "structural-anchor"),
      textCue("D", "structural-anchor"),
      textCue("LINE", "structural-anchor"),
    ],
    notes:
      "Split the middle verb across the space bounded by two identical labels. The outer labels define where to read.",
  },
  {
    answer: "as easy as one two three",
    category: "numbers",
    difficultyHint: 8,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "recursive_visual_pun"],
    visualCues: [
      textCue("AS", "structural-anchor"),
      textCue("EZ", "structural-anchor"),
      textCue("AS", "structural-anchor"),
      textCue("1", "structural-anchor"),
      textCue("2", "structural-anchor"),
      textCue("3", "structural-anchor"),
    ],
    notes:
      "The letters in the comparison must be sounded out, then the count completes a familiar saying.",
  },
  {
    answer: "a picture is worth a thousand words",
    category: "sayings",
    difficultyHint: 9,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "triple_layer_composition"],
    visualCues: [
      catalogCue("sun", "semantic-anchor"),
      textCue("1", "structural-anchor"),
      textCue("0", "structural-anchor"),
      textCue("0", "structural-anchor"),
      textCue("0", "structural-anchor"),
      textCue("WORDS", "structural-anchor"),
    ],
    notes:
      "Make a single picture stand for a quantity on the other side of a visible equality. Group the digits as a number.",
  },
  {
    answer: "the beginning of the end",
    category: "sequence",
    difficultyHint: 8,
    techniqueAffinity: ["recursive_visual_pun", "rare_but_fair_idiom"],
    visualCues: [
      textCue("START", "structural-anchor"),
      textCue("E", "structural-anchor"),
      textCue("N", "structural-anchor"),
      textCue("D", "structural-anchor"),
      textCue("FINISH", "structural-anchor"),
    ],
    notes:
      "Mark only the first character of a final word in a sequence. Make its location, not a synonym, do the work.",
  },
  {
    answer: "every second counts",
    category: "time",
    difficultyHint: 8,
    techniqueAffinity: ["recursive_visual_pun", "triple_layer_composition"],
    visualCues: [
      textCue("TICK", "structural-anchor"),
      textCue("1", "structural-anchor"),
      textCue("TICK", "structural-anchor"),
      textCue("2", "structural-anchor"),
      textCue("TICK", "structural-anchor"),
      textCue("3", "structural-anchor"),
    ],
    notes:
      "A clock rhythm singles out every second position. Only those positions should form the count.",
  },
  {
    answer: "third time lucky",
    category: "time",
    difficultyHint: 8,
    techniqueAffinity: ["cultural_common_knowledge_plus_twist", "rare_but_fair_idiom"],
    visualCues: [
      catalogCue("clock", "semantic-anchor"),
      catalogCue("clock", "semantic-anchor"),
      catalogCue("clock", "semantic-anchor"),
      textCue("NO", "structural-anchor"),
      textCue("NO", "structural-anchor"),
      textCue("YES", "structural-anchor"),
    ],
    notes:
      "Align each timepiece with one outcome so only the third changes. Use the repeated icons to disambiguate time.",
  },
  {
    answer: "one thing after another",
    category: "sequence",
    difficultyHint: 8,
    techniqueAffinity: ["recursive_visual_pun", "rare_but_fair_idiom"],
    visualCues: [
      textCue("ANOTHER", "structural-anchor"),
      textCue("THING", "structural-anchor"),
      textCue("ANOTHER", "structural-anchor"),
      textCue("THING", "structural-anchor"),
      textCue("1", "structural-anchor"),
    ],
    notes:
      "Repeat a pair, then isolate the single word that consistently follows the other. Avoid a plain row of the answer.",
  },
  {
    answer: "a race against time",
    category: "movement",
    difficultyHint: 8,
    techniqueAffinity: ["triple_layer_composition", "cultural_common_knowledge_plus_twist"],
    visualCues: [
      textCue("START", "structural-anchor"),
      textCue("RACE", "structural-anchor"),
      catalogCue("clock", "semantic-anchor"),
      textCue("ECAR", "structural-anchor"),
      textCue("FINISH", "structural-anchor"),
    ],
    notes:
      "Use opposing reading directions and the clock as the opposing runner. Remove any decoration unrelated to the race.",
  },
  {
    answer: "six feet under",
    category: "numbers",
    difficultyHint: 8,
    techniqueAffinity: ["rare_but_fair_idiom", "triple_layer_composition"],
    visualCues: [
      textCue("GROUND", "structural-anchor"),
      textCue("FT", "structural-anchor"),
      textCue("FT", "structural-anchor"),
      textCue("FT", "structural-anchor"),
      textCue("FT", "structural-anchor"),
      textCue("FT", "structural-anchor"),
      textCue("FT", "structural-anchor"),
    ],
    notes:
      "Arrange six identical units below a ground reference; counting the units and locating them both matter.",
  },
  {
    answer: "a change of heart",
    category: "transformation",
    difficultyHint: 7,
    techniqueAffinity: ["false_lead_visual", "idiom_as_picture"],
    visualCues: [
      textCue("H", "structural-anchor"),
      textCue("EAR", "structural-anchor"),
      textCue("T", "structural-anchor"),
      catalogCue("heart", "semantic-anchor"),
    ],
    notes:
      "Contrast a word with its changed center. The picture confirms which word, while the center explains the action.",
  },
  {
    answer: "in two minds",
    category: "position",
    difficultyHint: 7,
    techniqueAffinity: ["spatial_preposition_play", "multi_layer_phonetic"],
    visualCues: [
      textCue("M", "structural-anchor"),
      textCue("IN", "structural-anchor"),
      textCue("D", "structural-anchor"),
      textCue("MIND", "structural-anchor"),
    ],
    notes:
      "Use the letters IN inside one of two minds. Location and number must both be necessary.",
  },
  {
    answer: "keep an eye on it",
    category: "position",
    difficultyHint: 7,
    techniqueAffinity: ["spatial_preposition_play", "multi_layer_phonetic"],
    visualCues: [
      catalogCue("eye", "semantic-anchor"),
      textCue("IT", "structural-anchor"),
      textCue("KEEP", "structural-anchor"),
      textCue("1", "structural-anchor"),
    ],
    notes:
      "Put a single eye above its short object. Use an explicit retention cue, not an invisible instruction.",
  },
  {
    answer: "big fish in a small pond",
    category: "scale",
    difficultyHint: 7,
    techniqueAffinity: ["size_or_case_semantics", "idiom_as_picture"],
    visualCues: [
      catalogCue("fish", "semantic-anchor"),
      textCue("P", "structural-anchor"),
      textCue("O", "structural-anchor"),
      textCue("ND", "structural-anchor"),
    ],
    notes:
      "Make the fish disproportionately large within tiny separated pond fragments, with no text overprint.",
  },
  {
    answer: "the small hours",
    category: "time",
    difficultyHint: 7,
    techniqueAffinity: ["size_or_case_semantics", "false_lead_visual"],
    visualCues: [
      textCue("1 AM", "structural-anchor"),
      textCue("2 AM", "structural-anchor"),
      textCue("3 AM", "structural-anchor"),
      textCue("NOON", "structural-anchor"),
    ],
    notes:
      "Contrast the tiny early morning times with a normal-sized daytime reference. Avoid a generic clock puzzle.",
  },
  {
    answer: "a tall order",
    category: "scale",
    difficultyHint: 7,
    techniqueAffinity: ["size_or_case_semantics", "idiom_as_picture"],
    visualCues: [
      textCue("O", "structural-anchor"),
      textCue("R", "structural-anchor"),
      textCue("D", "structural-anchor"),
      textCue("E", "structural-anchor"),
      textCue("R", "structural-anchor"),
    ],
    notes:
      "Build an unusually tall vertical reading. Use the contrast with a neighboring ordinary order as a visible check.",
  },
  {
    answer: "under your nose",
    category: "position",
    difficultyHint: 7,
    techniqueAffinity: ["spatial_preposition_play", "false_lead_visual"],
    visualCues: [
      textCue("YOUR", "structural-anchor"),
      textCue("NOSE", "structural-anchor"),
      textCue("H", "structural-anchor"),
      textCue("ERE", "structural-anchor"),
    ],
    notes:
      "A short deictic word is split just beneath the second word. The player should find what was in plain sight.",
  },
  {
    answer: "a penny for your thoughts",
    category: "phonetic",
    difficultyHint: 7,
    techniqueAffinity: ["multi_layer_phonetic", "idiom_as_picture"],
    visualCues: [
      textCue("1p", "phonetic-anchor"),
      textCue("4", "phonetic-anchor"),
      textCue("UR", "phonetic-anchor"),
      textCue("IDEA", "semantic-anchor"),
      textCue("IDEA", "semantic-anchor"),
    ],
    notes:
      "The amount is a coin, the next digit is a sound and the repeated ideas describe what is being bought.",
  },
  {
    answer: "too good to be true",
    category: "phonetic",
    difficultyHint: 7,
    techniqueAffinity: ["multi_layer_phonetic", "false_lead_visual"],
    visualCues: [
      textCue("2", "phonetic-anchor"),
      textCue("GOOD", "phonetic-anchor"),
      textCue("2", "phonetic-anchor"),
      textCue("B", "phonetic-anchor"),
      textCue("TRUE", "phonetic-anchor"),
    ],
    notes:
      "Have the repeated digit serve two different grammatical roles. A letter name supplies the missing verb.",
  },
  {
    answer: "a drop in the ocean",
    category: "scale",
    difficultyHint: 7,
    techniqueAffinity: ["size_or_case_semantics", "spatial_preposition_play"],
    visualCues: [
      textCue("SEA", "structural-anchor"),
      textCue("SEA", "structural-anchor"),
      textCue("DROP", "structural-anchor"),
      textCue("SEA", "structural-anchor"),
      textCue("SEA", "structural-anchor"),
    ],
    notes:
      "Use one tiny outlier inside the repeated sea field. Avoid drawing text on top of other text.",
  },
  {
    answer: "a cut above the rest",
    category: "position",
    difficultyHint: 7,
    techniqueAffinity: ["spatial_preposition_play", "idiom_as_picture"],
    visualCues: [
      textCue("C", "structural-anchor"),
      textCue("UT", "structural-anchor"),
      textCue("REST", "structural-anchor"),
      textCue("REST", "structural-anchor"),
    ],
    notes:
      "The separable upper word is itself cut. Its location relative to the remaining group completes the reading.",
  },
  {
    answer: "a light at the end of the tunnel",
    category: "perspective",
    difficultyHint: 8,
    techniqueAffinity: ["rare_but_fair_idiom", "cultural_common_knowledge_plus_twist"],
    visualCues: [
      textCue("T", "structural-anchor"),
      textCue("U", "structural-anchor"),
      textCue("N", "structural-anchor"),
      textCue("N", "structural-anchor"),
      textCue("E", "structural-anchor"),
      textCue("L", "structural-anchor"),
      catalogCue("lightbulb", "semantic-anchor"),
    ],
    notes:
      "Use diminishing letters to suggest depth. The one light must occupy the far end, not just sit next to the word.",
  },
] as const;

const phraseBankCuePlanIssues = PHRASE_BANK.flatMap((entry) =>
  (entry.visualCues ?? []).flatMap((cue) => {
    if (cue.kind !== "catalog") return [];
    return resolveCuratedPictogram(cue.concept)
      ? []
      : [`${entry.answer}: ${cue.concept} is not an approved catalog cue`];
  })
);

if (phraseBankCuePlanIssues.length) {
  throw new Error(`Invalid phrase-bank visual cue plan: ${phraseBankCuePlanIssues.join("; ")}`);
}

function normalize(answer: string): string {
  return answer.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Sample phrase-bank entries matched to tier + techniques, excluding banned answers.
 */
export function samplePhraseBank(input: {
  targetDifficulty: number;
  preferredTechniques: string[];
  bannedAnswerKeys: Set<string>;
  recentCategories?: readonly { id: string; count: number }[];
  theme?: string;
  category?: string;
  limit?: number;
  /** Keep answer-first prompts free of classic tropes. */
  excludeOverused?: boolean;
  /** Keep strict answer-first prompts grounded by a host-owned cue plan. */
  requireVisualCuePlan?: boolean;
}): PhraseBankEntry[] {
  const limit = input.limit ?? 8;
  if (!Number.isSafeInteger(limit) || limit <= 0) return [];
  const bandMin = Math.max(3, input.targetDifficulty - 2);
  const bandMax = Math.min(10, input.targetDifficulty + 2);
  const tech = new Set(input.preferredTechniques);
  const theme = input.theme?.toLowerCase();
  const category = input.category?.toLowerCase();
  const recent = new Map(input.recentCategories?.map(({ id, count }) => [id.toLowerCase(), count]));

  const scored = PHRASE_BANK.flatMap((entry) => {
    if (input.bannedAnswerKeys.has(normalize(entry.answer))) {
      return [];
    }
    if (input.excludeOverused && entry.overused) {
      return [];
    }
    if (input.requireVisualCuePlan && !entry.visualCues?.length) {
      return [];
    }
    let score = 0;
    if (entry.difficultyHint >= bandMin && entry.difficultyHint <= bandMax) score += 4;
    else score -= Math.abs(entry.difficultyHint - input.targetDifficulty);

    const affinityHits = entry.techniqueAffinity.filter((t) => tech.has(t)).length;
    if (tech.size && !affinityHits) return [];
    score += affinityHits * 3;
    score -= Math.abs(entry.difficultyHint - input.targetDifficulty) * 2;
    if (category && entry.category === category) score += 6;
    else score -= Math.min(4, recent.get(entry.category) ?? 0);
    if (theme && (entry.answer.includes(theme) || entry.notes?.toLowerCase().includes(theme)))
      score += 6;

    // Prefer fresher answers — overused tropes are anti-inspiration
    if (entry.overused) score -= 5;

    // Mild randomness so dailies don't always pick the same top seeds
    score += Math.random() * 1.5;
    return [{ entry, score }];
  }).sort((a, b) => b.score - a.score);

  // Keep the prompt useful for strict answer-first reservation: each
  // technique gets a representative seed before we spend the remaining
  // prompt budget on the highest-scoring nearby answers.
  const selected: PhraseBankEntry[] = [];
  const selectedKeys = new Set<string>();
  const categories = new Map<string, number>();
  const seenClues = new Set<string>();
  const pool = scored.map(({ entry, score }) => ({
    entry,
    score,
    key: normalize(entry.answer),
    clues: (entry.visualCues ?? []).flatMap((cue) =>
      cue.kind === "operator" ? [] : [cue.kind === "catalog" ? cue.concept : normalize(cue.content)]
    ),
  }));
  function pick(technique?: string): boolean {
    let best: (typeof pool)[number] | undefined;
    let highest = -Infinity;
    for (const candidate of pool) {
      const { entry, key, clues } = candidate;
      if (
        selectedKeys.has(key) ||
        (technique && !entry.techniqueAffinity.includes(technique as TechniqueId))
      )
        continue;
      const repeated = clues.filter((clue) => seenClues.has(clue)).length;
      const value =
        candidate.score - repeated * 3 - (category ? 0 : (categories.get(entry.category) ?? 0) * 3);
      if (value > highest) {
        highest = value;
        best = candidate;
      }
    }
    if (!best) return false;
    selected.push(best.entry);
    selectedKeys.add(best.key);
    categories.set(best.entry.category, (categories.get(best.entry.category) ?? 0) + 1);
    for (const clue of best.clues) seenClues.add(clue);
    return true;
  }
  for (const technique of tech) {
    pick(technique);
    if (selected.length >= limit) break;
  }
  while (selected.length < limit && pick()) {
    // A repeated motif costs more on each pass, without banning scarce seeds.
  }

  return selected;
}

export function phraseBankSize(): number {
  return PHRASE_BANK.length;
}
