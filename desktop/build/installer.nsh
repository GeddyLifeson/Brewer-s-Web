# The installer, dressed like the rest of Lotusweft: moving pictures, its own colours and lettering, and a short fanfare at the end.
# electron-builder puts this file in front of its own script. The films come from desktop/art/make.mjs.
!include "LogicLib.nsh"
!include "WinMessages.nsh"

!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!ifndef BUILD_UNINSTALLER
!define MUI_BGCOLOR 0E5A62
!define MUI_TEXTCOLOR FFF3D9
!define MUI_CUSTOMFUNCTION_GUIINIT paintWindow

Var film
Var lettering
Var stripe1
Var stripe2
Var stripe3

!macro customInit
  InitPluginsDir
  File "/oname=$PLUGINSDIR\pad.avi" "${BUILD_RESOURCES_DIR}/pad.avi"
  File "/oname=$PLUGINSDIR\flight.avi" "${BUILD_RESOURCES_DIR}/flight.avi"
  File "/oname=$PLUGINSDIR\orbit.avi" "${BUILD_RESOURCES_DIR}/orbit.avi"
  File "/oname=$PLUGINSDIR\fanfare.wav" "${BUILD_RESOURCES_DIR}/fanfare.wav"
  File "/oname=$PLUGINSDIR\righteous.ttf" "${BUILD_RESOURCES_DIR}/righteous.ttf"
!macroend

!macro hideControl ID
  GetDlgItem $0 $HWNDPARENT ${ID}
  ShowWindow $0 ${SW_HIDE}
!macroend
# The grey lines and the name of the tool that made this window. Every page brings them back.
Function hideGrey
  !insertmacro hideControl 1028
  !insertmacro hideControl 1256
  !insertmacro hideControl 1035
  !insertmacro hideControl 1036
  !insertmacro hideControl 1045
FunctionEnd
Function paintWindow
  SetCtlColors $HWNDPARENT FFF3D9 0E5A62
  Call hideGrey
  System::Call 'gdi32::AddFontResourceExW(w "$PLUGINSDIR\righteous.ttf", i 0x10, p 0)'
  CreateFont $lettering "Righteous" 19 400
  # Windows' own film player, which has been in every version since 95.
  System::Call '*(i 8, i 0x80) p .r0'
  System::Call 'comctl32::InitCommonControlsEx(p r0)'
  System::Free $0
FunctionEnd

# A film over part of a page. It loops by itself and needs no timer.
!macro playFilm PAGE NAME W H
  System::Call 'user32::CreateWindowExW(i 0, w "SysAnimate32", w "", i 0x50000004, i 0, i 0, i ${W}, i ${H}, p ${PAGE}, p 0, p 0, p 0) p .s'
  Pop $film
  SendMessage $film 0x467 0 "STR:$PLUGINSDIR\${NAME}.avi"
  System::Call 'user32::SetWindowPos(p $film, p 0, i 0, i 0, i ${W}, i ${H}, i 0x40)'
!macroend

!macro stripe VAR COLOUR Y
  System::Call 'user32::CreateWindowExW(i 0, w "STATIC", w "", i 0x50000000, i 0, i ${Y}, i 800, i 3, p $HWNDPARENT, p 0, p 0, p 0) p .s'
  Pop ${VAR}
  SetCtlColors ${VAR} "" ${COLOUR}
  System::Call 'user32::SetWindowPos(p ${VAR}, p 0, i 0, i 0, i 0, i 0, i 0x43)'
!macroend
Function showStripes
  ${If} $stripe1 == ""
    !insertmacro stripe $stripe1 FF7A38 57
    !insertmacro stripe $stripe2 FFC23D 60
    !insertmacro stripe $stripe3 3CC0B2 63
  ${EndIf}
  ShowWindow $stripe1 ${SW_SHOW}
  ShowWindow $stripe2 ${SW_SHOW}
  ShowWindow $stripe3 ${SW_SHOW}
FunctionEnd
Function hideStripes
  ${If} $stripe1 != ""
    ShowWindow $stripe1 ${SW_HIDE}
    ShowWindow $stripe2 ${SW_HIDE}
    ShowWindow $stripe3 ${SW_HIDE}
  ${EndIf}
FunctionEnd

!macro paintControl PAGE ID
  GetDlgItem $1 ${PAGE} ${ID}
  System::Call 'uxtheme::SetWindowTheme(p r1, w " ", w " ")'
  SetCtlColors $1 FFF3D9 0E5A62
!macroend

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Ready for liftoff"
  !define MUI_WELCOMEPAGE_TEXT "This puts Lotusweft on your computer, with every Commander card and the combo lab on board. It works without internet.$\r$\n$\r$\nIt takes about a minute, and you can remove it like any other program."
  !insertmacro skipPageIfUpdated
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW welcomeShow
  !insertmacro MUI_PAGE_WELCOME
Function welcomeShow
  Call hideGrey
  Call hideStripes
  StrCpy $0 $mui.WelcomePage
  !insertmacro playFilm $0 pad 164 314
  SendMessage $mui.WelcomePage.Title ${WM_SETFONT} $lettering 1
FunctionEnd
!macroend

Function folderShow
  Call hideGrey
  Call showStripes
  FindWindow $0 "#32770" "" $HWNDPARENT
  SetCtlColors $0 FFF3D9 0E5A62
  !insertmacro paintControl $0 1006
  !insertmacro paintControl $0 1020
  !insertmacro paintControl $0 1023
  !insertmacro paintControl $0 1024
  GetDlgItem $1 $0 1019
  SetCtlColors $1 12303A FFF3D9
FunctionEnd
Function copyShow
  Call hideGrey
  Call showStripes
  FindWindow $0 "#32770" "" $HWNDPARENT
  SetCtlColors $0 FFF3D9 0E5A62
  !insertmacro paintControl $0 1006
  GetDlgItem $1 $0 1027
  ShowWindow $1 ${SW_HIDE}
  GetDlgItem $1 $0 1016
  ShowWindow $1 ${SW_HIDE}
  GetDlgItem $1 $0 1006
  System::Call 'user32::SetWindowPos(p r1, p 0, i 0, i 175, i 450, i 16, i 0x4)'
  GetDlgItem $1 $0 1004
  System::Call 'uxtheme::SetWindowTheme(p r1, w " ", w " ")'
  System::Call 'user32::SetWindowPos(p r1, p 0, i 0, i 195, i 450, i 13, i 0x4)'
  SendMessage $1 0x409 0 0x387AFF
  SendMessage $1 0x2001 0 0x4A430A
  !insertmacro playFilm $0 flight 450 172
FunctionEnd
# The folder page is ours, because electron-builder's leaves no room for colours.
!macro customPageAfterChangeDir
  !include StrContains.nsh
Function folderLeave
  # Whatever folder is chosen, the program gets one of its own inside it.
  ${StrContains} $0 "${APP_FILENAME}" $INSTDIR
  ${If} $0 == ""
    StrCpy $INSTDIR "$INSTDIR\${APP_FILENAME}"
  ${EndIf}
FunctionEnd
  !insertmacro skipPageIfUpdated
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW folderShow
  !define MUI_PAGE_HEADER_TEXT "Pick a landing site"
  !define MUI_PAGE_HEADER_SUBTEXT "The suggested folder is fine for almost everyone."
  !insertmacro MUI_PAGE_DIRECTORY
  !define allowToChangeInstallationDirectory
  !define MUI_PAGE_CUSTOMFUNCTION_PRE folderLeave
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW copyShow
  !define MUI_PAGE_HEADER_TEXT "On our way"
  !define MUI_PAGE_HEADER_SUBTEXT "Bringing the cards aboard."
!macroend

!macro customFinishPage
Function startApp
  ${If} ${isUpdated}
    StrCpy $1 "--updated"
  ${Else}
    StrCpy $1 ""
  ${EndIf}
  ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
FunctionEnd
  !define MUI_FINISHPAGE_TITLE "You have landed"
  !define MUI_FINISHPAGE_TEXT "Lotusweft is in your Start menu and on your desktop.$\r$\n$\r$\nDeck files open with a double-click."
  !define MUI_FINISHPAGE_BUTTON "Done"
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_TEXT "Open Lotusweft now"
  !define MUI_FINISHPAGE_RUN_FUNCTION startApp
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW finishShow
  !insertmacro MUI_PAGE_FINISH
Function finishShow
  Call hideGrey
  Call hideStripes
  StrCpy $0 $mui.FinishPage
  !insertmacro playFilm $0 orbit 164 314
  SendMessage $mui.FinishPage.Title ${WM_SETFONT} $lettering 1
  StrCpy $0 $mui.FinishPage.Run
  System::Call 'uxtheme::SetWindowTheme(p r0, w " ", w " ")'
  SetCtlColors $mui.FinishPage.Run FFF3D9 0E5A62
  System::Call 'winmm::PlaySoundW(w "$PLUGINSDIR\fanfare.wav", p 0, i 0x20003)'
FunctionEnd
!macroend
!endif
