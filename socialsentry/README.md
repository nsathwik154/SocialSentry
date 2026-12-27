# SocialSentry V2.0.1

Student-focused Chrome extension prototype addressing academic distractions, privacy and security risks, misinformation, and exposure to age-inappropriate content.

## Installation (developer mode)

1. Extract the ZIP into a folder.
2. If upgrading an existing SocialSentry installation, copy the files into the original folder, replacing matching files, and reload the existing extension. Do not uninstall it unless you want to lose its local settings.
3. In Chrome, open chrome://extensions/ and turn on Developer mode.
4. For a new installation, choose Load unpacked and select the extracted folder containing manifest.json.
5. Confirm version 2.0.1, open the popup and choose Student Dashboard or Exam Guide.
6. Refresh any previously open websites to use the current content scripts.

## Default protection (V2.0.1)

On a fresh install, Focus Mode, Content Safety (adult and gambling starter lists and across-site filtering), Privacy Guardian and browsing analytics initialize automatically. Existing users retain saved preferences, including OFF settings. Opening the popup does not turn a deliberately disabled feature back on. Turn Focus Mode off when you need access to an enabled distraction domain. Content Safety and Exam Mode restrictions are independent. Refresh web pages already open when installing or updating.

## Modules

- Focus Mode and Website Block Manager
- Estimated active browsing and domain-level screen-time analytics
- Privacy Guardian: rule-based URL, HTTP and insecure-form warnings
- Smart Fact Checker: language indicators and user-guided evidence checks
- Content Safety: configured domain blocking and local age-label/caption filtering
- Exam Mode and Study Timer: temporary independent website rules, pause/resume and session history
- Examination guide with safe demonstration steps and viva questions

## Final live verification checklist

- [ ] Dashboard and popup show the engine connected.
- [ ] Focus Mode restricts an enabled test domain and releases it when turned off.
- [ ] Screen-time data is visible after normal browsing.
- [ ] Privacy controls and counters synchronize.
- [ ] Fact Checker analyzes the fictional example.
- [ ] Content Safety demo hides the age-labelled fictional card and can restrict example.com.
- [ ] Exam Mode's one-minute session starts, counts down and removes its own restrictions at completion.
- [ ] Opening Exam Guide shows the project explanation and viva questions.

## Scope and limitations

SocialSentry is not a separate social networking service. It does not provide its own messaging, student accounts or social feed. Domain restrictions and text indicators do not provide complete parental controls, trained AI image/video moderation, definitive phishing detection or automated factual verification. Browsing times and study timers are estimates and do not measure attention. Rules are independent: if a URL remains blocked, check all three protection modes. Chrome alarms can be delayed during sleep or shutdown.

V2.0.1 adds default-on initialization and startup rule reconciliation for Content Safety, preserving saved user choices and independent restriction rules. Simulated regression tests are not a substitute for the final live Chrome tests.
