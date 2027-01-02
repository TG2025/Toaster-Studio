// Usernames in the library, such as CrispyComet4827. People get one, they don't type one, so a real name never shows up.
// The page picks it and the server only accepts names made from these words.
const FIRST = ['Crispy', 'Golden', 'Toasty', 'Buttery', 'Crunchy', 'Cosmic', 'Turbo', 'Pixel', 'Neon', 'Velvet', 'Mellow', 'Sunny', 'Lucky', 'Fuzzy', 'Zesty', 'Electric', 'Sleepy', 'Jolly', 'Magnetic', 'Analog', 'Midnight', 'Rapid', 'Cheerful', 'Curious'];
const SECOND = ['Comet', 'Waffle', 'Bagel', 'Crumb', 'Crouton', 'Robot', 'Otter', 'Falcon', 'Panda', 'Rocket', 'Cactus', 'Noodle', 'Pickle', 'Walrus', 'Badger', 'Synth', 'Planet', 'Muffin', 'Penguin', 'Lantern', 'Gecko', 'Button', 'Circuit', 'Biscuit'];
const any = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
export const makeName = () => FIRST[any(FIRST.length)] + SECOND[any(SECOND.length)] + (1000 + any(9000));
export const isName = (s) => { const m = /^([A-Z][a-z]+)([A-Z][a-z]+)([1-9]\d{3})$/.exec(s); return !!m && FIRST.includes(m[1]) && SECOND.includes(m[2]); };
