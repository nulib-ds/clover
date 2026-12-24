import { resourceByKey } from "docs/components/Playground/playground-config";
import { type CallKey, CALLS, FOOTAGE, TURNER } from "docs/lib/agents-calls";

/**
 * What AI + MCP's first three stories show, one for each thing Clover does with an AI
 * (Mat, 2026-12-07: "Present, Answer, and Compose as three things. they could either
 * exist on their own or compound to together"), each a turn of a conversation with what
 * Clover's MCP server shows for it (`CALLS`, drawn by `Result.tsx`), over one of three
 * examples chosen above them (Mat, 2026-12-19: "above this, show three examples. 1
 * hokusai, 2 nuremburg trials, 3, james turner", then "each example should adjust the
 * present/answer/compose sections accordingly."; around Mount Fuji alone from
 * 2026-12-18, "above this, do three examples. present. answer. compose. do them all
 * around fuji."), so the three stories show a Collection of prints, a film, and
 * annotations across photographs:
 *
 * - Hokusai's Thirty-six Views of Mount Fuji presented as a gallery, then one of
 *   them opened as a person remembers it; The Great Wave opened at Mount Fuji; and a narrative layout asked for by its parts, a story that
 *   walks through four of the prints, from the sea to the summit ("make it more of a
 *   narrative story telling item. use fuji again.", then "do this across multiple
 *   manifests. be more specific in your composition suggestion for layouts. ask to build
 *   a narrative layout that walks through multiple manifests and tells a story."),
 *   refined in a turn of its own ("add an inbetween step and this final one. we want to
 *   demonstrate refinement."): the story as one page across the prints' own Manifests, a
 *   pager at the top right stepping through its parts, the print the whole width; and
 *   then a last turn ("add a second step, a followup question that asks for animation
 *   between each annotation when next button is clicked. the focus should pan
 *   zoom/toggle between manifests."): the same, the view gliding to each part, from one
 *   print's Manifest to the next.
 * - The Nuremberg trials, the judgment's film: its Manifest presented in the Viewer; the
 *   film opened at the moment Rudolf Hess is led out of the dock; and a layout for
 *   reading the judgment as it is read, the film beside its transcript, refined by what
 *   is added to it, its chapters.
 * - James Turner, an AnnotationPage that tags him in photographs of Northwestern's
 *   University Archives: the page presented as a gallery of its annotations; a contact
 *   sheet of May 3, 1968, opened on what the students' signs say; and his story as an
 *   article whose picture moves as it is read, refined by a look asked for, a library's
 *   colors (Mat, 2026-12-24: "refining them to fit new styling standards. the james
 *   turner one especially need a little more touch.").
 *
 * Each is asked, and answered, in IIIF's own words, a Collection, a Manifest, a Canvas
 * and its annotations, as a person studying it would (Mat, 2026-12-19: "use IIIF language
 * and frame things from a researchers perspective. don't use generic language."), in
 * whole sentences ("don't use fragments. say exactly what it is trying to do."). A reply
 * says what the story's words and the question have not ("build out an outline so that we
 * do not repeat things"): what is shown, never the question again.
 */
export type Focus = "present" | "answer" | "compose";

/**
 * The tool each example's answer comes from, by its title (`agentTools()`,
 * `docs/lib/webmcp/tools.ts`), the human name the page gives it (Mat, 2026-12-18: "name
 * the tools but make it human named like the original plan."). In a conversation the
 * server's preview presents, answers, and composes, so it is each example's tool.
 * `docs/lib/agents-page.test.ts` holds the title to the tool's.
 */
export const PREVIEW_TOOL = "Preview a Clover layout";

/**
 * A turn of a conversation: what a person asks, the call that answers it and what the
 * call is given, as the plan's examples say what the model calls, and Clover's words on
 * what it shows.
 */
export interface Turn {
  asked: string;
  call: CallKey;
  given: string;
  reply: string;
}

/** A story's conversation: a turn, then the follow-ups asked of what it shows, if any. */
export interface Conversation extends Turn {
  then?: Turn[];
}

/**
 * One of the page's examples: its name, as the picker gives it, a few words of IIIF on
 * what it is, as the homepage's select says of its resources (its type, then how much of
 * it there is), a picture of it, linked from its publisher and never copied, and what
 * each story shows of it.
 */
export interface Example {
  key: "hokusai" | "nuremberg" | "turner";
  name: string;
  holds: string;
  thumbnail: string;
  focuses: Record<Focus, Conversation>;
}

export type ExampleKey = Example["key"];

/** A picture of one of the homepage's resources: the same address, so it loads once. */
const pictured = (key: string) => resourceByKey(key)?.thumbnail ?? "";

export const EXAMPLES: readonly Example[] = [
  {
    key: "hokusai",
    name: "Hokusai",
    holds: "Collection of 46 Manifests",
    thumbnail: pictured("prints"),
    focuses: {
      present: {
        asked: `Show me Hokusai's Thirty-six Views of Mount Fuji: ${CALLS.collection.resource}`,
        call: "collection",
        given: "with the Collection's address",
        reply:
          "The Collection opens as a gallery of its 46 prints, with a cell for each Manifest. Choose one, and it opens in a lightbox, where you can zoom in.",
        then: [
          {
            asked: "I remember one where the mountain is red. Can you open it?",
            call: "red",
            given: "with that print's Manifest, from the Collection's list",
            reply:
              "This is Fine Wind, Clear Morning, often called Red Fuji. Your assistant has the title of every print in the Collection, and it knew this one by its other name.",
          },
        ],
      },
      answer: {
        asked: "Where's Mount Fuji in The Great Wave?",
        call: "fuji",
        given: "with the print's Manifest and an annotation on its Canvas",
        reply:
          "There it is, in the trough of the wave, small enough to miss. The annotation is your assistant’s, on the Canvas for this conversation alone.",
      },
      compose: {
        asked:
          "Build a narrative layout that walks through four of Hokusai's views of Mount Fuji and tells a story: one print at a time, a pager to move between them, and the story beside each.",
        call: "story",
        given:
          "with a Manifest made of the four prints, the story as annotations on each Canvas",
        reply:
          "The story runs from the sea to the summit, in four prints. The pager moves from one Canvas to the next, and each annotation beside the print goes to its region.",
        then: [
          {
            asked:
              "Let's refine it. Put the story's title over each print's, move the pager to the top right so it steps through the story's parts, and let the print fill the width.",
            call: "refined",
            given:
              "with the story as one AnnotationPage across the four prints' own Manifests, in a layout of its titles, a pager, and the Body",
            reply:
              "The pager now steps through the story’s eight annotations, and opens each in its own print’s Manifest, on its region.",
          },
          {
            asked:
              "Now animate it: each time I press Next, pan and zoom to the story's next part, switching prints when the story moves on.",
            call: "walked",
            given:
              "with the same AnnotationPage and layout, the Body set to animate",
            reply:
              "Each Next now glides to the next annotation, and across to the next print when the story moves on. If you’ve asked your system for reduced motion, it goes straight to each.",
          },
        ],
      },
    },
  },
  {
    key: "nuremberg",
    name: "Nuremberg trials",
    holds: "Manifest with video and a transcript",
    thumbnail: pictured("footage"),
    focuses: {
      present: {
        asked: `Show me this film of the judgment at Nuremberg: ${FOOTAGE}`,
        call: "footage",
        given: "with the Manifest's address",
        reply:
          "The Manifest opens in the Viewer, with the film ready to play. Its chapters, its transcript, and the annotations that follow Rudolf Hess are each a press away.",
      },
      answer: {
        asked: "When is Rudolf Hess led out of the dock?",
        call: "dock",
        given:
          "with the film's Manifest and an annotation at a time and a region of its Canvas",
        reply:
          "The film opens at 1:25, where Hess stands and is led out of the dock. Your assistant’s annotation marks that region of the Canvas for the fifteen seconds it takes.",
      },
      compose: {
        asked:
          "Build a layout for reading the judgment as it's read: the film on one side, and its transcript beside it.",
        call: "judgment",
        given:
          "with the film's Manifest and what the layout needs, a transcript",
        reply:
          "The film sits beside its transcript, which keeps the line being read in view as it plays. Press a line, and the film plays from there.",
        then: [
          {
            asked: "Add the film's chapters to that pane.",
            call: "studied",
            given:
              "with the same Manifest, and chapters added to what the layout needs",
            reply:
              "The pane is now a Panel with two tabs, Contents and Transcript. Choose a chapter, and the film goes to it.",
          },
        ],
      },
    },
  },
  {
    key: "turner",
    name: "James Turner",
    holds: "AnnotationPage across 12 Manifests",
    // Him in front of the Bursar's Office, in a photograph the page tags him in: a square
    // of the photograph, without the mount it was scanned on.
    thumbnail:
      "https://iiif.dc.library.northwestern.edu/iiif/3/fd9e70a3-6195-4836-ac51-df1fa94bb8c6/900,420,1500,1125/480,/0/default.jpg",
    focuses: {
      present: {
        asked: `Show me where James Turner, a lead negotiator in the 1968 takeover of Northwestern's Bursar's Office, is tagged in these photographs: ${TURNER}`,
        call: "tagged",
        given: "with the AnnotationPage's address",
        reply:
          "The AnnotationPage opens as a gallery, with a cell for each of its 15 annotations. Choose one, and its photograph’s Manifest opens in a lightbox, on the region that tags him.",
      },
      answer: {
        asked:
          "What do the students' signs say in this contact sheet of May 3, 1968?",
        call: "signs",
        given: "with the sheet's Manifest and two annotations on its Canvas",
        reply:
          "The sheet opens on the first sign, with its words beside it, and the next is one press away. The archive’s record quotes the first one too, so you can check your assistant’s reading against it.",
      },
      compose: {
        asked:
          "Write James Turner's story as an article. Begin with that contact sheet, end with his 1973 lecture, and move the picture to each part as I read.",
        call: "article",
        given:
          "with the sheet's Manifest, and a layout of the Body and six Passages",
        reply:
          "Scroll the article, and the picture goes with you: from frame to frame of the contact sheet, and then to another Manifest for the lecture. Its facts come from the photographs’ records, or link to their source.",
        then: [
          {
            asked:
              "Now set it in our library's colors: white on our purple, #4e2a84.",
            call: "dressed",
            given: "with the same layout, and the two colors as its styling",
            reply:
              "It’s the same article, in your library’s colors. Clover checks that every word stays readable on them, and the page keeps them when you export it.",
          },
        ],
      },
    },
  },
];

/** The example the page opens on, and shows where scripts do not run. */
export const FIRST: ExampleKey = EXAMPLES[0].key;
