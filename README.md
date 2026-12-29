# Task manager

A simple website for adding, editing and completing tasks. It is plain HTML, CSS
and JavaScript, so there is nothing to install and no account to create.

This is a practice sample, not client work. The sample tasks in it are made up.

![The task list on a desktop screen](screenshots/desktop.png)

## Run it

Open `index.html` in a browser. To put it online, upload the whole folder to any
web host.

## What it does

- Add a task with an optional due date and note.
- Edit any task, or delete it. Deleting can be undone for 8 seconds.
- Set a task to To do, In progress or Done, or tick it when it is finished.
- Show tasks by status, by day, or by searching their text, in English or Arabic.
- See how many open tasks each of the next seven days has.
- Keep every task saved in the browser after a refresh.

It works on phones, tablets and desktop screens, with a mouse, touch or only the
keyboard.

![The same page on a tablet and a phone](screenshots/tablet-and-phone.png)

![Editing a task](screenshots/edit.png)

## Files

| File | What is in it |
| --- | --- |
| `index.html` | The parts of the page |
| `css/styles.css` | Colours, fonts and layout |
| `js/tasks.js` | The task data: saving, searching, grouping |
| `js/app.js` | What happens on screen when someone clicks or types |

## Common changes

- **Colours and fonts:** the list at the top of `css/styles.css`.
- **Page title:** `<title>` and `<h1>` in `index.html`.
- **Status names, date language, undo time:** the first lines of `js/app.js`.
- **Sample tasks:** `samples()` near the end of `js/tasks.js`.

## How it was checked

Automated checks in Microsoft Edge covered:

- adding, editing, completing, deleting and undoing, with the mouse and with only
  the keyboard
- keeping tasks after a refresh and in two open tabs, and what happens when the
  browser blocks or damages the saved data
- widths from 320 to 1920 pixels, the size of buttons for touch, and colour
  contrast
- dates in six time zones, from New York to Auckland

It has not been checked in Firefox or Safari yet.

## Good to know

Tasks are saved in the browser they were typed in. They do not appear on another
device, and clearing the browser's site data deletes them. Accounts and tasks
shared between people would need a server.
