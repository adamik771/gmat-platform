export type Step = { target: HTMLElement; title: string; text: string; extra: boolean }

export type TourPage = "Analytics" | "Practice" | "Review" | "Study Plan"

export function stepsFor(root: HTMLElement, page: TourPage) {
  const steps: Step[] = []
  let extra = false
  function add(name: string, title: string, text: string) {
    const selector = name.startsWith("#") ? name + " > summary" : '[data-tour="' + name + '"]'
    const target = Array.from(root.querySelectorAll<HTMLElement>(selector)).find(el => el.getClientRects().length)
    if (target) steps.push({ target, title, text, extra })
    return !!target
  }

  if (page === "Analytics") {
    add("baseline", "Set your starting score", "Taken an official mba.com practice exam? Enter the result here. It’s a reference point, separate from your accuracy on practice sets.")
    add("firstSet", "Get your first results", "Your baseline is in. Finish a practice set to see your accuracy and timing here.")
    add("custom", "Start with one topic", "Build a short set on a topic you’ve studied. Use fresh questions to find out what you can solve without hints.")
    add("modules", "What unlocks next?", "Each report needs a different amount of practice. Check the requirement on its tile before planning another set.")

    add("section", "Pick one section", "Choose Quant, Verbal or Data Insights to narrow the weekly trend and topic list. The detailed reports below still cover all sections.")
    add("accuracy", "Read accuracy and time together", "Compare the number of questions and time per answer before judging a change in accuracy. Replays don’t count toward this trend.")
    add("noRecent", "No recent scores here", "This view covers the last eight weeks. Switch sections or complete a fresh practice set to add a result.")
    if (!add("topic", "Find a topic to practise", "Each row shows all-time accuracy. Give more weight to a topic with many attempts than one with five. Select a row to practise.")) {
      add("topics", "Build a topic history", "A topic appears here after five attempts. Try a short set on the same skill to get a useful comparison.")
    }
    add("next", "Choose your next task", "This suggestion follows the section you selected. Use it to work on one weak spot, then try a fresh question before moving on.")

    extra = true
    add("expand", "See the rest of your topics", "Expand the list to compare more skills in this section. Collapsing the list keeps your filter.")
    add("pace", "Where does time go?", "Compare your average with the target for each section. Look at a few slow attempts before deciding where to speed up.")
    add("confidence", "Check your confidence", "Look for questions you felt sure about but got wrong. Those are useful places to check for a rule you’ve misunderstood.")
    add("patterns", "Notice rushed mistakes", "Fast and slow are relative to your own pace in each section. Review a fast miss to see whether you skipped a step.")
    add("difficulty", "Separate speed from difficulty", "Compare accuracy and time within the same section. If easy questions take as long as hard ones, revisit the underlying method.")
  }

  if (page === "Practice") {
    add("resume", "Pick up your saved set", "Resume practice takes you back to your unfinished questions. Check the position above before starting a different set.")
    add("drill", "Try the recommended drill", "Start drill opens the suggested topic. If you’ve just finished a chapter, you can choose its test below instead.")
    add("build", "Make a practice set", "Choose the topics and length in Test Builder. Try one skill after a lesson, or mix topics to practise choosing a method.")
    add("filter", "Narrow the chapter list", "Choose a section to see only its chapters. All brings the other sections back.")
    add("search", "Find a chapter", "Type part of the chapter title. Search stays inside the selected section, so switch to All if a chapter seems to be missing.")
    add("test", "Choose a chapter test", "Check the number and difficulty of the questions before you start. A completed test opens your results first.")

    extra = true
    add("retake", "Try a test again", "Use Retake for a new attempt. Select the test itself to review your last answers instead.")
    add("builder", "Choose your own mix", "Test Builder lets you pick topics and set length. Mix two similar topics to practise recognising which method to use.")
    add("queue", "Revisit old misses", "Open Review for questions due again. Try each one from memory before reading the explanation.")
    add("history", "Look back at a session", "Open a past set to check your answers and explanations without starting another attempt.")
  }

  if (page === "Review") {
    add("due", "What’s due today?", "These questions have come back for another try. Solve them before looking at the explanation to check what you remember.")
    add("review", "Pick a section", "Choose a section to start. Check the focus areas and prioritise overdue questions if you’re short on time.")
    add("clear", "Nothing due today", "Your queue is clear for now. Questions return at intervals, so you don’t need to repeat a set just to fill the queue.")
    add("practice", "Try something new", "Choose a fresh set in Practice to check whether you can apply the same method to a different question.")
    add("saved", "Find your bookmarks", "Saved questions are the ones you picked yourself. You can revisit them here even when they aren’t due.")
    add("queue", "See the full queue", "Open the full list to see questions and weak concepts in priority order. Use it to choose a specific item to revisit.")

    extra = true
    add("mixed", "Mix familiar topics", "Try a mixed set from past practice. With no single topic to guide you, the first challenge is choosing the method.")
    add("chapters", "Refresh a concept", "If you can’t explain a method yet, revisit the chapter before trying another question.")
    add("offline", "Study without a connection", "Open the offline drill while you’re still connected to check which questions are available.")
    add("errors", "Explain the mistake", "Use the error log to record what went wrong and the step you’ll check next time. That’s different from solving the question again.")
  }

  if (page === "Study Plan") {
    add("start", "Start here each day", "Start studying opens the next task in today’s plan. Finish the block to move on, or pause and come back later.")
    add("continue", "Continue today’s session", "You’ve already finished a block. Continue studying opens the next one without repeating completed work.")
    add("resume", "Pick up where you left off", "You have a saved question set. Resume it here before starting a different set.")
    add("exam", "It’s a mock exam day", "Open Exams to find your official practice exam and log your scores afterward. Set aside uninterrupted time.")
    add("rest", "Nothing left for today", "There are no unfinished blocks today. Check the week below for your next session.")
    add("time", "Only have 20 minutes?", "Choose Custom and enter 20 to see what fits. A partial block stays open and your weekly hours stay the same.")

    add("hours", "Set this week’s hours", "Set the time you can study each day through Sunday. Busy this Friday? Change Friday here. Your usual hours return on Monday.")
    add("adjust", "Change your usual schedule", "Set your exam date, regular hours and catch-up time here. If you already confirmed this week’s hours, the new hours start next Monday.")
    if (!add("block", "Check in after studying", "Open a block for its steps. Mark it done, choose Needs work or move it. This changes the plan, not your chapter progress.")) {
      add("task", "See what a block involves", "Open a task to see the steps and why it’s on your plan. Opening it does not mark it complete.")
    }
    add("skip", "Can’t study today?", "This replans the rest of today without undoing completed work. If only one block needs to move, open that block instead.")
    add("available", "Free after all?", "Make today available again so the planner can use the time you originally set aside.")

    extra = true
    add("roadmap", "Look ahead to exam day", "Roadmap shows your projected weeks and mocks. Open a week to see its tasks, or choose Weekly plan to return to this week.")
    add("cards", "Review what you’ve learned", "Start with the cards due today or choose a chapter. Try to recall each answer before revealing it.")

    add("pager", "Browse your weeks", "Use the arrows to look ahead without moving any work. Today brings you back to the current week.")
    add("week", "Open a week", "See the tasks and time planned for that week. Future weeks can change as you study.")
    add("hoursSplit", "See where the time goes", "Compare scheduled time with available hours. The colours show how the plan divides that time across subjects.")
    add("why", "Why these topics?", "See why the plan prioritises certain chapters, how your hours are split and when to take your next mock.")
    add("milestone", "Find your next milestone", "Check what you’re working toward and whether you need to reserve time for a full practice exam.")
    add("#retention", "Check what stuck", "Compare your first week with day eight onwards on fresh questions. A Revisit flag is a cue to try a new question on that topic.")
    add("#pace", "Check your reading pace", "See how the plan estimates reading and recall time. It adjusts as you complete more sections in each subject.")
    add("#official-practice", "Include official questions", "Choose a chapter, practise with official materials, then log the set here. Your entry guides the next set without changing graded scores.")
    add("links", "Go deeper when you need to", "Use Progress and mastery for weak areas, Detailed study path for the longer plan, and Analytics to review your results.")
  }
  return steps
}
