// Church testimonials shown on the home page.
//
// To add one, append an object to TESTIMONIALS:
//   quote   (required) the testimonial text, no surrounding quote marks
//   name    (required) person's name
//   role    (optional) e.g. "Lead Pastor"
//   church  (required) church name
//   location(optional) e.g. "Austin, TX"
//   photo   (optional) path in /public, e.g. "/testimonial-jane.webp"
//   logo    (optional) church logo in /public. Assumed white-on-transparent.
//
// Only add real quotes that the person has approved for public use.
export const TESTIMONIALS = [
  {
    quote:
      "I haven’t seen anything like Six Seeds before: it’s completely focused on creating daily disciples and evangelizing new growth. Since we started, members have built daily study habits, small group leaders are using it for discussion points, and I can see what our people care about most.",
    name: "Ivan S. Pitts",
    role: "Senior Pastor",
    church: "Second Baptist Church",
    location: "Santa Ana, CA",
    photo: "/testimonial-ivan-pitts.webp",
    // White-on-transparent artwork; the component darkens it for the cream page.
    logo: "/testimonial-ivan-pitts-church-logo.webp",
  },
];
