# Lounge for Disney+

Browse Disney+ from the couch on a Windows PC. Move through a rotating featured banner, brand hubs and horizontal shelves using a controller.

**[Download for Windows x64](https://github.com/CizzleGH/lounge-for-disney-plus/releases/latest/download/Lounge-for-DisneyPlus-Windows-x64.exe)** &nbsp; · &nbsp; [Release notes](https://github.com/CizzleGH/lounge-for-disney-plus/releases/latest)

Save the single EXE in a folder you can write to and run it. No ZIP, installer or separate artwork folder is needed. The binary is unsigned.

Windows 10 or 11, x64, with [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) and an internet connection.

## Home

Move from the featured title to a brand hub or a shelf of movies and shows.

![Lounge for Disney+ — Home](docs/d-hubs.jpg)

## Browse

Follow the focus ring across a row of titles.

![Lounge for Disney+ — Browse](docs/d-shelf.jpg)

## Search

Use a controller or type on your keyboard. Signed-out search covers titles on the page.

![Lounge for Disney+ — Search](docs/d-search.jpg)

Screenshots show the signed-out app. Titles and availability vary by region and date.

## TV player

Disney+ has a cyan timeline and playback buttons along the bottom. Move right from Play through Forward to the audio and subtitle icon.

- **A / Cross** reveals hidden controls. Press again on Play or Pause to toggle playback.
- **B / Circle** cancels a seek or closes a panel. Hide the controls before backing out of the video.
- **LB / RB** or **L1 / R1** previews a ten-second jump. Hold to repeat. Press **A** to commit or **B** to cancel. Left and right also seek when the timeline has focus or the controls are hidden.
- **Settings** includes mute and restart for on-demand video. Audio and subtitle options, Skip Intro and Next Episode depend on the controls exposed by the service.

Scrubbing pauses playback and shows up to five thumbnails spaced ten seconds apart. The highlighted thumbnail represents the current ten-second interval. The timeline shows the exact destination. Press **LB / RB** or **L1 / R1** to start, then use left and right. Press **A / Cross** to jump or **B / Circle** to cancel. You can also drag the timeline.

When the service supplies no usable preview images, Lounge temporarily seeks the paused player to show one preview where seeking is available. Cancelling restores the original position locally. The service may record these temporary seeks in watch progress.

The overlay activates on compatible watch pages. Use **View / F10 → Use standard website** for the service’s own interface.

![Lounge for Disney+ player with a sample clip](docs/player.jpg)

This is the running app with a local test clip, example episode labels and a simulated Next Episode prompt. Image credit goes to [NASA / Bill Anders, Apollo 8](https://science.nasa.gov/resource/apollo-8s-iconic-earthrise/). The controls draw on [Disney+ TV audio controls](https://help.disneyplus.com/article/disneyplus-video-language) and [PS5 controls](https://seekingtech.com/how-to-change-audio-and-subtitle-languages-in-the-disney-plus-ps5-app/).

## Controls

| Controller | Keyboard | Action |
|---|---|---|
| D-pad or left stick | Arrow keys | Move focus |
| A / Cross | Enter | Select |
| B / Circle | Esc | Go back or close a panel |
| Y / Triangle | / | Search |
| View / Create | F10 | Open Lounge settings |
| Menu / Options | F11 | Toggle full screen |
| LB / RB | | Change the featured title |

Choose **Log In** to use your Disney account. Signed-out search filters titles on the current page. You can use a keyboard and mouse for account forms.

Open **Lounge** to change hardware acceleration (restart required), switch to the standard website or open Edge. If a page changes and the TV layout is unavailable, the app can still display the service’s website.

## Account and playback

This is an independent app. Disney+ handles sign-in, subscriptions and playback on its own pages. Lounge has no login server and grants no free access to paid content. You need your own account and any subscription required for what you watch. The app uses a dedicated local WebView2 profile in `%LOCALAPPDATA%\LoungeForDisneyPlus`. Sign out on shared PCs.

Tested on signed-out pages with simulated controller input. Signed-in screens, protected playback and physical controllers have not been verified. If playback is unavailable, use **Open in Microsoft Edge** in the Lounge menu. You may need to sign in again in Edge.

## Automatic updates

The release EXE checks this repository for a newer stable release at startup. It verifies the expected asset URL, size and GitHub SHA-256 digest before replacing the EXE. Restart to run the new version. Keep the app in a writable NTFS folder. Set the environment variable `LOUNGE_DISABLE_UPDATES=1` before launch to opt out.

If a connection drops or GitHub is still preparing a release, leave Lounge open. It retries temporary failures twice in the background, normally after 4 and 15 seconds. GitHub may request a longer wait. If the update still fails, Lounge checks again the next time you launch it.

To troubleshoot an update, open `%LOCALAPPDATA%\LoungeForDisneyPlus` in File Explorer. The last two checks are recorded locally in `update.log` and `update.previous.log`. An installed update takes effect when you reopen Lounge.

## Build from source

Install stable Rust for Windows MSVC, the Visual Studio C++ build tools and a Windows SDK. Run PowerShell in this folder.

```powershell
.\Build.ps1
cargo test --locked --all-features
```

The output is `dist/Lounge-for-DisneyPlus-Windows-x64.exe`. Local builds leave automatic updates off by default. Use `.\Build.ps1 -GitHubUpdates` to follow this repository’s releases. Forks should change the repository and asset constants in `src/updates.rs` first.

## Console references

[Xbox One](https://www.windowscentral.com/disney-app-xbox-one-now-available-download-service-lights) and [PlayStation](https://www.techradar.com/news/disney-plus-ps4) screenshots informed the featured banner, brand hubs and shelves. The sidebar follows [Disney’s TV navigation guide](https://help.disneyplus.com/article/disneyplus-home-menu). This Windows interface is unofficial and is not affiliated with or endorsed by Disney+. Artwork and trademarks belong to their respective owners.
