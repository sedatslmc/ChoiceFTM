import {
  Ambulance, Atom, BookOpen, Bot, Brain, Briefcase, Brush, Calculator, Camera, ChefHat, Clapperboard, Code, Coins, Compass, Cpu,
  Dices, Drama, Dumbbell, Earth, FlaskConical, Footprints, Gamepad2, Goal, GraduationCap, Guitar, Hammer, Handshake, HandHeart,
  Headphones, Heart, HeartPulse, Landmark, Languages, Laptop, Leaf, Lightbulb, Megaphone, MessageCircle, Mic, Microscope, Mountain,
  Music, Newspaper, Palette, PawPrint, PenLine, Piano, Puzzle, Recycle, Rocket, Ruler, Salad, Scale, Scissors, ShieldCheck, Sigma,
  Snowflake, Sparkles, Sprout, Star, Telescope, Trophy, Users, Video, Volleyball, Waves, Wrench, Bike, Tent,
  type LucideIcon,
} from "lucide-react";

/**
 * Icons für Module und Kategorien. Gespeichert wird nur der Name (z. B. "calculator"),
 * damit die Liste später wachsen kann, ohne dass sich die Datenbank ändert.
 * Unbekannte Namen zeigen das Ersatz-Icon.
 */
export const ICON_GROUPS: { label: string; icons: Record<string, { Icon: LucideIcon; label: string }> }[] = [
  {
    label: "Lernen",
    icons: {
      "graduation-cap": { Icon: GraduationCap, label: "Abschluss" },
      "book-open": { Icon: BookOpen, label: "Buch" },
      calculator: { Icon: Calculator, label: "Rechnen" },
      sigma: { Icon: Sigma, label: "Mathematik" },
      "pen-line": { Icon: PenLine, label: "Schreiben" },
      ruler: { Icon: Ruler, label: "Geometrie" },
      languages: { Icon: Languages, label: "Sprachen" },
      "message-circle": { Icon: MessageCircle, label: "Konversation" },
      brain: { Icon: Brain, label: "Denken" },
      lightbulb: { Icon: Lightbulb, label: "Idee" },
    },
  },
  {
    label: "Naturwissenschaft & Technik",
    icons: {
      cpu: { Icon: Cpu, label: "Technik" },
      code: { Icon: Code, label: "Programmieren" },
      laptop: { Icon: Laptop, label: "Computer" },
      bot: { Icon: Bot, label: "Robotik" },
      wrench: { Icon: Wrench, label: "Werkstatt" },
      hammer: { Icon: Hammer, label: "Handwerk" },
      "flask-conical": { Icon: FlaskConical, label: "Chemie" },
      atom: { Icon: Atom, label: "Physik" },
      microscope: { Icon: Microscope, label: "Biologie" },
      telescope: { Icon: Telescope, label: "Astronomie" },
      rocket: { Icon: Rocket, label: "Rakete" },
    },
  },
  {
    label: "Gesundheit & Sport",
    icons: {
      "heart-pulse": { Icon: HeartPulse, label: "Gesundheit" },
      ambulance: { Icon: Ambulance, label: "Erste Hilfe" },
      salad: { Icon: Salad, label: "Ernährung" },
      dumbbell: { Icon: Dumbbell, label: "Fitness" },
      goal: { Icon: Goal, label: "Fußball" },
      volleyball: { Icon: Volleyball, label: "Ballsport" },
      trophy: { Icon: Trophy, label: "Wettkampf" },
      bike: { Icon: Bike, label: "Radfahren" },
      footprints: { Icon: Footprints, label: "Laufen" },
      waves: { Icon: Waves, label: "Schwimmen" },
      mountain: { Icon: Mountain, label: "Bergsport" },
      snowflake: { Icon: Snowflake, label: "Wintersport" },
    },
  },
  {
    label: "Kunst & Kultur",
    icons: {
      palette: { Icon: Palette, label: "Kunst" },
      brush: { Icon: Brush, label: "Malen" },
      scissors: { Icon: Scissors, label: "Basteln" },
      music: { Icon: Music, label: "Musik" },
      mic: { Icon: Mic, label: "Gesang" },
      guitar: { Icon: Guitar, label: "Gitarre" },
      piano: { Icon: Piano, label: "Klavier" },
      headphones: { Icon: Headphones, label: "Hören" },
      drama: { Icon: Drama, label: "Theater" },
      camera: { Icon: Camera, label: "Fotografie" },
      clapperboard: { Icon: Clapperboard, label: "Film" },
      video: { Icon: Video, label: "Video" },
    },
  },
  {
    label: "Gesellschaft & Natur",
    icons: {
      users: { Icon: Users, label: "Gemeinschaft" },
      "hand-heart": { Icon: HandHeart, label: "Soziales" },
      handshake: { Icon: Handshake, label: "Partner" },
      megaphone: { Icon: Megaphone, label: "Schülervertretung" },
      newspaper: { Icon: Newspaper, label: "Schülerzeitung" },
      landmark: { Icon: Landmark, label: "Politik" },
      scale: { Icon: Scale, label: "Recht" },
      briefcase: { Icon: Briefcase, label: "Beruf" },
      coins: { Icon: Coins, label: "Wirtschaft" },
      earth: { Icon: Earth, label: "Welt" },
      leaf: { Icon: Leaf, label: "Umwelt" },
      sprout: { Icon: Sprout, label: "Garten" },
      recycle: { Icon: Recycle, label: "Nachhaltigkeit" },
      "paw-print": { Icon: PawPrint, label: "Tiere" },
      tent: { Icon: Tent, label: "Outdoor" },
      compass: { Icon: Compass, label: "Orientierung" },
    },
  },
  {
    label: "Sonstiges",
    icons: {
      "chef-hat": { Icon: ChefHat, label: "Kochen" },
      puzzle: { Icon: Puzzle, label: "Rätsel" },
      dices: { Icon: Dices, label: "Spiele" },
      "gamepad-2": { Icon: Gamepad2, label: "Gaming" },
      "shield-check": { Icon: ShieldCheck, label: "Sicherheit" },
      heart: { Icon: Heart, label: "Herz" },
      star: { Icon: Star, label: "Stern" },
      sparkles: { Icon: Sparkles, label: "Sonstiges" },
    },
  },
];

const ALL = Object.fromEntries(ICON_GROUPS.flatMap((g) => Object.entries(g.icons)));
export const ICON_NAMES = Object.keys(ALL);
export const FALLBACK_ICON = "sparkles";

export function isIconName(name: string | null | undefined): name is string {
  return Boolean(name && name in ALL);
}

export function iconComponent(name: string | null | undefined): LucideIcon {
  return (name && ALL[name]?.Icon) || Sparkles;
}

export function iconLabel(name: string | null | undefined): string {
  return (name && ALL[name]?.label) || "Sonstiges";
}

/**
 * Farben der Kategorien. Ein Modul trägt die Farbe seiner Kategorie, das Icon kann es selbst wählen.
 * Klassen stehen ausgeschrieben da, damit Tailwind sie findet. `hsl` ist dieselbe Farbe als
 * HSL-Tripel (wie in src/lib/category-colors.ts) für Stellen mit CSS-Variablen, z. B. die Schulstunden-Leiste.
 */
export const ICON_COLORS = {
  blue: { label: "Blau", hsl: "211 100% 50%", tile: "bg-blue-500/[0.14] text-blue-600 dark:text-blue-300", text: "text-blue-600 dark:text-blue-300", swatch: "bg-blue-500" },
  teal: { label: "Türkis", hsl: "190 85% 40%", tile: "bg-teal-500/[0.15] text-teal-700 dark:text-teal-300", text: "text-teal-700 dark:text-teal-300", swatch: "bg-teal-500" },
  green: { label: "Grün", hsl: "142 64% 40%", tile: "bg-green-500/[0.15] text-green-700 dark:text-green-300", text: "text-green-700 dark:text-green-300", swatch: "bg-green-500" },
  amber: { label: "Gelb", hsl: "48 95% 45%", tile: "bg-amber-400/[0.2] text-amber-700 dark:text-amber-300", text: "text-amber-700 dark:text-amber-300", swatch: "bg-amber-400" },
  orange: { label: "Orange", hsl: "32 95% 50%", tile: "bg-orange-500/[0.15] text-orange-600 dark:text-orange-300", text: "text-orange-600 dark:text-orange-300", swatch: "bg-orange-500" },
  red: { label: "Rot", hsl: "354 85% 52%", tile: "bg-red-500/[0.14] text-red-600 dark:text-red-300", text: "text-red-600 dark:text-red-300", swatch: "bg-red-500" },
  pink: { label: "Pink", hsl: "330 75% 55%", tile: "bg-pink-500/[0.14] text-pink-600 dark:text-pink-300", text: "text-pink-600 dark:text-pink-300", swatch: "bg-pink-500" },
  violet: { label: "Violett", hsl: "291 60% 52%", tile: "bg-violet-500/[0.15] text-violet-600 dark:text-violet-300", text: "text-violet-600 dark:text-violet-300", swatch: "bg-violet-500" },
  slate: { label: "Grau", hsl: "230 10% 50%", tile: "bg-foreground/[0.08] text-muted-foreground", text: "text-muted-foreground", swatch: "bg-slate-400" },
} as const;
export type IconColor = keyof typeof ICON_COLORS;
export const COLOR_NAMES = Object.keys(ICON_COLORS) as IconColor[];
export const FALLBACK_COLOR: IconColor = "slate";

export function colorClasses(color: string | null | undefined) {
  return ICON_COLORS[(color && color in ICON_COLORS ? color : FALLBACK_COLOR) as IconColor];
}

/** Startwerte der mitgelieferten Kategorien (wie Migration 0012). */
export const DEFAULT_CATEGORY_ICONS: Record<string, { icon: string; color: IconColor }> = {
  NACHHILFE: { icon: "graduation-cap", color: "blue" },
  GESUNDHEIT: { icon: "heart-pulse", color: "red" },
  SPORT: { icon: "dumbbell", color: "green" },
  KREATIV: { icon: "palette", color: "violet" },
  TECHNIK: { icon: "cpu", color: "teal" },
  SPRACHEN: { icon: "languages", color: "orange" },
  SONSTIGES: { icon: "sparkles", color: "slate" },
};

/** Stichwörter im Modultitel → passendes Icon, solange die Lehrperson keins gewählt hat. */
const KEYWORDS: [RegExp, string][] = [
  [/mathe|rechn/i, "calculator"],
  [/deutsch|schreib|lese|literatur/i, "pen-line"],
  [/englisch|franz|spanisch|italienisch|latein|sprach|russisch|türkisch/i, "languages"],
  [/erste.?hilfe|sanität|rotes kreuz/i, "ambulance"],
  [/gesund|ernähr/i, "heart-pulse"],
  [/fu(ß|ss)ball/i, "goal"],
  [/volley|basket|handball|ball/i, "volleyball"],
  [/lauf|leichtathlet/i, "footprints"],
  [/schwimm/i, "waves"],
  [/kletter|wander|bergsport/i, "mountain"],
  [/ski|snowboard|winter/i, "snowflake"],
  [/\brad|fahrrad|bike/i, "bike"],
  [/fitness|kraft|sport/i, "dumbbell"],
  [/theater|schauspiel|drama/i, "drama"],
  [/chor|gesang|sing/i, "mic"],
  [/gitarre/i, "guitar"],
  [/klavier|piano/i, "piano"],
  [/musik|band/i, "music"],
  [/foto/i, "camera"],
  [/film|video/i, "clapperboard"],
  [/kunst|zeichn|\bmal/i, "palette"],
  [/bastel|werk(en|stätte)/i, "scissors"],
  [/robot/i, "bot"],
  [/program|coding|informatik|software/i, "code"],
  [/elektro|technik/i, "cpu"],
  [/chemie/i, "flask-conical"],
  [/physik/i, "atom"],
  [/biolog/i, "microscope"],
  [/astro/i, "telescope"],
  [/koch|back/i, "chef-hat"],
  [/schach|rätsel/i, "puzzle"],
  [/spiel/i, "dices"],
  [/garten/i, "sprout"],
  [/umwelt|klima|nachhaltig/i, "leaf"],
  [/tier/i, "paw-print"],
  [/zeitung/i, "newspaper"],
  [/wirtschaft|finanz|geld/i, "coins"],
  [/recht/i, "scale"],
  [/politik/i, "landmark"],
  [/sozial|ehrenamt/i, "hand-heart"],
  [/nachhilfe|lern/i, "graduation-cap"],
];

export function suggestIcon(title: string): string | null {
  return KEYWORDS.find(([re]) => re.test(title))?.[1] ?? null;
}

/** Was ein Modul zeigt: eigenes Icon, sonst ein passendes zum Titel, sonst das Icon der Kategorie. */
export type IconFields = { title: string; icon?: string | null; categoryIcon?: string | null; color?: string | null };
export function moduleIcon(m: IconFields): { icon: string; color: string } {
  return {
    icon: (isIconName(m.icon) && m.icon) || suggestIcon(m.title) || (isIconName(m.categoryIcon) && m.categoryIcon) || FALLBACK_ICON,
    color: m.color || FALLBACK_COLOR,
  };
}
