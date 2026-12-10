"use strict";

const portfolioBooks = [
  {
    id: "activity-books",
    title: "Activity Books",
    color: "#e9ab5d",
    cover: "images/coloring/c7.png",
    folder: "coloring",
    files: "c1.png c2.png c3.png c3_.png c4.png c4_.png c5.png c5_.png c7.png c8.png c8_.png c9.png c10.png c11.png"
  },
  {
    id: "manga",
    title: "Manga",
    color: "#dba1b1",
    cover: "images/manga/m15.png",
    folder: "manga",
    files: "m21.png m22.png m17.png m18.png m1.png m2.png m3.png m4.png m5.png m6.png m8.png m9.png m10.png m12.png m13.png m14.png m15.png m16.png m19.png m20.png m23.png m24.png m25.png m26.png"
  },
  {
    id: "cartoonish",
    title: "Cartoonish",
    color: "#baa6e6",
    cover: "images/history/d18.png",
    folder: "history",
    files: [
      "bio-bootcamp-page-1.webp bio-bootcamp-bacteria-comic.webp bio-bootcamp-fungi.webp bio-bootcamp-goats.webp",
      "d1.png d2.png d3.png d4.png d5.png d6.png d7.png d8.png d9.png d10.png d12.png d13.png d14.png d15.png d16.png d17.png d17_.png d18.png d19.png d20.png d21.png d22.png d23.png d24.png d25.png d26.png d27.png d28.png d29.png d30.png"
    ].join(" ")
  },
  {
    id: "whimsical",
    title: "Whimsical",
    color: "#9bc5a1",
    cover: "images/pencil/p13.png",
    folder: "pencil",
    files: "p1.png p2.png p3.png p4.png p5.png p6.png p7.png p8.png p9.png p10.png p11.png p12.png p13.png p14.png p14_.png p15.png p16.png p17.png"
  },
  /*
  {
    id: "pixel-art",
    title: "Pixel Art",
    color: "#98bae2",
    cover: "images/pixel/p2.png",
    folder: "pixel",
    files: [
      "p1.png p2.png pope.png",
      "reactor-rush-cover.png reactor-rush-arena.png reactor-rush-outrage.png reactor-rush-aevilok.png reactor-rush-roster.png reactor-rush-lineup.png",
      "floor-zero-key-art.png floor-zero-crt.png floor-zero-outrage.png floor-zero-erebus.png",
      "sword.mp4 s2.mp4 Aevilok.mp4 erebus_launcher.mp4 menu_showcase.mp4 multi_gameplay.mp4 outrage_showcase.mp4 shooting_erebus.mp4 ig.mp4 3.png 2.mp4 1.mp4"
    ].join(" ")
  },
  */
  {
    id: "about",
    title: "About",
    color: "#e6bca6",
    cover: "images/simple-logo-3.png",
    openingLeft: {
      type: "text",
      heading: "Contact",
      links: [
        { label: "mariostinis@hotmail.gr", href: "mailto:mariostinis@hotmail.gr" },
        { label: "Upwork", href: "https://www.upwork.com/freelancers/mariostinis", newTab: true }
      ]
    },
    pages: [
      {
        type: "text",
        heading: "About me",
        text: "Hi! I am Marios Rafail Stinis a full-time illustrator and part-time pencil hoarder."
      },
      {
        type: "text",
        heading: "Characters",
        text: "I specialize in bringing characters to life, whether they’re goofy, grumpy or magical."
      },
      {
        type: "text",
        heading: "Stories",
        text: "From children’s books to manga and quirky character designs, I love turning ideas into eye-catching visuals that make people smile, gasp, or say “aww.”"
      },
      {
        type: "text",
        heading: "What I do",
        text: "I can help with storytelling, character design, book illustration, and turning weird doodles into polished magic."
      },
      {
        type: "text",
        heading: "Let's make something fun together!",
        text: "Basically, if it needs a little more charm, I’m your artist.",
        links: [{ label: "Contact", href: "mailto:mariostinis@hotmail.gr" }]
      }
    ]
  }
];

for (const book of portfolioBooks) {
  book.pages ??= book.files.split(" ").map((file, index) => ({
    type: file.endsWith(".mp4") ? "video" : "image",
    src: `images/${book.folder}/${file}`,
    alt: `${book.title}, artwork ${index + 1}`
  }));
}
