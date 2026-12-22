MA Academy — Site-wide student account and language chooser update

Included website pages:
- index.html
- html.html
- css.html
- js.html
- py.html
- devloper.html

Shared files:
- ma-system.js (updated account popup, student details, Firestore XP read, language chooser, authentication and progress support)
- ma-system.css (profile and language chooser styling)
- firebase-config.js
- firestore.rules
- responsive-fix.css
- admin.html

How to apply:
1. Extract this ZIP into the same website repository/folder.
2. Replace the matching files in the repository with these versions.
3. Keep the existing images/ folder and other static assets already in your repository.
4. Publish the updated files using your usual GitHub Pages workflow.

The language chooser links to html.html, css.html, js.html and py.html.
Student XP is read from students/{uid}.xp in Firestore. The current Firestore rules already permit each signed-in student to read their own student document.


XP reward update: a successful code check in HTML, CSS, JavaScript, or Python awards 10 XP once per practice lesson. The award is stored in students/{uid}.progress and uses a Firestore transaction to prevent duplicate claims. Sign-in is required.
