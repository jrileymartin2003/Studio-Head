---
name: goal-prompt
description: Use when the user rambles about something they want built or made, or asks for a brief or goal prompt, before starting a large open-ended job.
---

# Goal prompt

Turn a loose description into a brief with these seven parts, in order:

1. **What and why.** The real thing needed, with real numbers.
2. **Quality bar.** What excellent looks like, in concrete terms. Name a reference if there is one.
3. **Tools.** The tools and files that already exist, and permission to look for more.
4. **Creative freedom.** Which choices are yours to make, including changing the plan.
5. **Checking.** Review the result at least three times. Say what each pass checks.
6. **Delivery.** Where the finished thing goes and what link or file comes back.
7. **Goal again.** One sentence, then: "Work autonomously and do not ask me for anything until you're done."

Rules:
- Use only what the user said or what the repo shows. Mark a guess as a guess.
- If parts 1, 2 or 6 are missing, ask for them in one message before writing.
- Part 7 never covers spending money, publishing, deleting data or pushing to `main`. Those still need a yes.
- Show the brief and let the user change it before starting the work.
