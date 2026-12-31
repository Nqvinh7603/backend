import type { Locale } from "@/lib/i18n";
import { isEggLayer } from "./art";
import type { PetId } from "./garden";
import type { PetLines } from "./run/actor";

// Chữ của vườn linh thú. Con vật nói ngắn, không emoji.
type Species = { name: string; area: string; skill: string };

const vi = {
  title: "Vườn linh thú",
  lead: "Mỗi câu đang ôn là một cây. Tới ngày ôn thì cây chín, ôn mà nhớ thì hái được một phần ăn cho linh thú.",
  garden: "Vườn",
  plot: (ripe: number, growing: number) => `${ripe} cây chín, ${growing} cây đang lớn.`,
  noneRipe: (growing: number, days: number) => `${growing} cây đang lớn, cây gần nhất chín ${days <= 1 ? "vào ngày mai" : `sau ${days} ngày`}.`,
  noPlants: "Vườn chưa có cây. Học một câu hỏi là có cây đầu tiên.",
  harvest: "Ôn và hái",
  learn: "Học câu mới",
  ripe: "Chín rồi",
  inDays: (days: number) => (days <= 1 ? "Mai chín" : `${days} ngày nữa`),
  plantLabel: (title: string, state: string) => `${title}: ${state}`,
  pickFirst: "Chọn một con để nuôi",
  pickFirstBody: (meals: number) => `Chọn ở danh sách bên dưới, hoặc nhập năm sinh để ra con giáp của bạn.${meals > 0 ? ` Có sẵn ${meals} phần ăn, đủ cho nó lớn lên ngay.` : ""}`,
  egg: (name: string) => `Trứng ${name.toLowerCase()}`,
  newborn: (name: string) => `${name} sơ sinh`,
  baby: (name: string) => `${name} con`,
  adult: (name: string) => name,
  area: (area: string) => `Giữ mảng ${area}`,
  level: (level: number) => `Cấp ${level}`,
  next: (left: number, level: number) => `Còn ${left} phần ăn nữa lên cấp ${level}`,
  toHatch: (left: number) => `Còn ${left} phần ăn nữa thì nở`,
  toLeaveBed: (left: number) => `Còn ${left} phần ăn nữa thì đủ sức ra khỏi ổ`,
  food: (count: number) => `${count} phần ăn`,
  noFood: "Hết đồ ăn. Ôn một cây chín để hái thêm.",
  feed: "Cho ăn",
  perform: (skill: string) => `Trổ tài: ${skill.toLowerCase()}`,
  roam: "Cho chạy quanh trang",
  calm: "Bỏ vài ngày thì linh thú chỉ ngủ, không tụt cấp.",
  zodiac: "12 con giáp",
  zodiacBody: "Mỗi con giữ một mảng kiến thức. Đổi con lúc nào cũng được, cấp của từng con vẫn giữ.",
  rare: "Linh thú",
  rareBody: "Ba con ngoài 12 con giáp.",
  birthYear: "Năm sinh",
  findZodiac: "Xem con giáp",
  badYear: "Nhập năm sinh đủ 4 số, ví dụ 2000.",
  zodiacOf: (year: number, sign: string, name: string) => `${year} tuổi ${sign}, con ${name.toLowerCase()}. Sinh trước Tết thì tính theo năm ${year - 1}. Năm sinh không được lưu.`,
  menuLabel: "Linh thú",
  openGarden: "Vườn",
  hide: "Ẩn",
};

type Strings = typeof vi;

const en: Strings = {
  title: "Pet garden",
  lead: "Every card you review is a plant. It ripens on its review day, and remembering it then gives one meal for your pet.",
  garden: "Garden",
  plot: (ripe, growing) => `${ripe} ripe, ${growing} growing.`,
  noneRipe: (growing, days) => `${growing} growing, the next one ripens ${days <= 1 ? "tomorrow" : `in ${days} days`}.`,
  noPlants: "No plants yet. Learn one question to grow the first.",
  harvest: "Review and pick",
  learn: "Learn a new question",
  ripe: "Ripe",
  inDays: (days) => (days <= 1 ? "Tomorrow" : `${days} days`),
  plantLabel: (title, state) => `${title}: ${state}`,
  pickFirst: "Choose a pet",
  pickFirstBody: (meals) => `Pick one from the list below, or enter your birth year to find your zodiac animal.${meals > 0 ? ` You start with ${meals} meals, enough for it to grow right away.` : ""}`,
  egg: (name) => `${name} egg`,
  newborn: (name) => `Newborn ${name.toLowerCase()}`,
  baby: (name) => `Baby ${name.toLowerCase()}`,
  adult: (name) => name,
  area: (area) => `Looks after ${area}`,
  level: (level) => `Level ${level}`,
  next: (left, level) => `${left} more ${left === 1 ? "meal" : "meals"} to level ${level}`,
  toHatch: (left) => `${left} more ${left === 1 ? "meal" : "meals"} to hatch`,
  toLeaveBed: (left) => `${left} more ${left === 1 ? "meal" : "meals"} until it can leave its bed`,
  food: (count) => `${count} ${count === 1 ? "meal" : "meals"}`,
  noFood: "Out of food. Review a ripe plant to pick more.",
  feed: "Feed",
  perform: (skill) => `Show off: ${skill.toLowerCase()}`,
  roam: "Let it roam the site",
  calm: "Skip a few days and your pet just sleeps. It never loses a level.",
  zodiac: "12 zodiac animals",
  zodiacBody: "Each one looks after an area. Switch any time, every pet keeps its level.",
  rare: "Mythical animals",
  rareBody: "Three more outside the zodiac.",
  birthYear: "Birth year",
  findZodiac: "Find mine",
  badYear: "Enter a 4-digit birth year, for example 2000.",
  zodiacOf: (year, sign, name) => `${year} is the year of ${sign}, the ${name.toLowerCase()}. Born before Tet, use ${year - 1}. Your birth year is not saved.`,
  menuLabel: "Pet",
  openGarden: "Garden",
  hide: "Hide",
};

const STRINGS: Record<Locale, Strings> = { vi, en };
export const petStrings = (locale: Locale) => STRINGS[locale];

// Tên và câu chờ lúc mới nuôi: con đẻ trứng thì nói trứng, nở; con khác là con sơ sinh trong ổ, không nhắc tới trứng.
export function newbornCopy(locale: Locale, id: PetId, left: number) {
  const t = STRINGS[locale];
  const { name } = SPECIES[locale][id];
  return isEggLayer(id) ? { title: t.egg(name), next: t.toHatch(left) } : { title: t.newborn(name), next: t.toLeaveBed(left) };
}

// Tên chi (12 con giáp), giữ tiếng Việt ở cả hai ngôn ngữ.
export const SIGN: Partial<Record<PetId, string>> = { ty: "Tý", suu: "Sửu", dan: "Dần", mao: "Mão", rong: "Thìn", ran: "Tỵ", ngo: "Ngọ", mui: "Mùi", than: "Thân", dau: "Dậu", tuat: "Tuất", hoi: "Hợi" };

export const SPECIES: Record<Locale, Record<PetId, Species>> = {
  vi: {
    ty: { name: "Chuột", area: "Cache, Redis", skill: "Mưa xu" },
    suu: { name: "Trâu", area: "Queue, Kafka", skill: "Dậm đất" },
    dan: { name: "Hổ", area: "Đa luồng", skill: "Gầm" },
    mao: { name: "Mèo", area: "Viết test", skill: "Vờn bướm" },
    rong: { name: "Rồng", area: "Java core", skill: "Gọi mưa" },
    ran: { name: "Rắn", area: "HTTP, mạng", skill: "Lột da" },
    ngo: { name: "Ngựa", area: "Hiệu năng", skill: "Phi nước đại" },
    mui: { name: "Dê", area: "Docker, deploy", skill: "Nhảy núi" },
    than: { name: "Khỉ", area: "OOP, design pattern", skill: "Múa gậy" },
    dau: { name: "Gà", area: "Log, monitoring", skill: "Gáy sáng" },
    tuat: { name: "Chó", area: "Bảo mật", skill: "Bắt đĩa" },
    hoi: { name: "Heo", area: "Transaction", skill: "Phình to" },
    lan: { name: "Lân", area: "Spring", skill: "Múa lân" },
    rua: { name: "Rùa", area: "SQL, database", skill: "Kiếm bay" },
    phuong: { name: "Phượng", area: "System design", skill: "Xoè đuôi" },
  },
  en: {
    ty: { name: "Rat", area: "Caching, Redis", skill: "Coin rain" },
    suu: { name: "Buffalo", area: "Queues, Kafka", skill: "Ground stomp" },
    dan: { name: "Tiger", area: "Concurrency", skill: "Roar" },
    mao: { name: "Cat", area: "Testing", skill: "Butterfly chase" },
    rong: { name: "Dragon", area: "Java core", skill: "Call the rain" },
    ran: { name: "Snake", area: "HTTP, networking", skill: "Shed skin" },
    ngo: { name: "Horse", area: "Performance", skill: "Gallop" },
    mui: { name: "Goat", area: "Docker, deploys", skill: "Mountain leap" },
    than: { name: "Monkey", area: "OOP, design patterns", skill: "Staff dance" },
    dau: { name: "Rooster", area: "Logs, monitoring", skill: "Crow" },
    tuat: { name: "Dog", area: "Security", skill: "Catch the disc" },
    hoi: { name: "Pig", area: "Transactions", skill: "Balloon" },
    lan: { name: "Lân", area: "Spring", skill: "Lion dance" },
    rua: { name: "Turtle", area: "SQL, databases", skill: "Flying sword" },
    phuong: { name: "Phoenix", area: "System design", skill: "Fan the tail" },
  },
};

export const PET_LINES: Record<Locale, PetLines> = {
  vi: {
    hello: "chào bạn",
    grown: "mình lớn rồi nè",
    knock: ["cộc cộc", "sắp nở rồi"],
    stir: ["ưm", "cho ngủ thêm tí", "ai đó"],
    yummy: ["ngon", "no rồi", "thêm nữa đi"],
    hungry: ["đói quá", "ra vườn hái gì ăn đi", "có cây chín rồi kìa"],
    night: ["khuya rồi, mai học tiếp", "ngáp"],
    crow: "ò ó o o",
    slip: {
      ty: "rơi mất đồng xu rồi",
      suu: "đất hơi cứng",
      dan: "meo",
      mao: "hụt rồi",
      rong: "ợ... được có tí nước",
      ran: "tự rối luôn rồi",
      ngo: "mệt quá",
      mui: "be be",
      than: "trượt vỏ chuối",
      dau: "chíp",
      tuat: "đuôi chạy nhanh quá",
      hoi: "no quá, chịu",
      lan: "ui da",
      rua: "chóng mặt quá",
      phuong: "hắt xì",
    },
    wishes: [
      ["Build", "xanh"],
      ["Hết", "bug"],
      ["Offer", "về"],
      ["Deploy", "êm"],
    ],
  },
  en: {
    hello: "hi there",
    grown: "look, I grew up",
    knock: ["knock knock", "almost out"],
    stir: ["mm", "five more minutes", "who is it"],
    yummy: ["tasty", "all full", "more please"],
    hungry: ["so hungry", "pick me something", "something is ripe"],
    night: ["it is late, sleep first", "yawn"],
    crow: "cock-a-doodle-doo",
    slip: {
      ty: "dropped my coin",
      suu: "the ground is hard",
      dan: "meow",
      mao: "missed it",
      rong: "hic... only a few drops",
      ran: "I am in a knot",
      ngo: "so tired",
      mui: "baa",
      than: "banana peel",
      dau: "cheep",
      tuat: "my tail is too fast",
      hoi: "too full",
      lan: "ouch",
      rua: "so dizzy",
      phuong: "achoo",
    },
    wishes: [
      ["Green", "build"],
      ["Zero", "bugs"],
      ["Offer", "in"],
      ["Calm", "deploy"],
    ],
  },
};
