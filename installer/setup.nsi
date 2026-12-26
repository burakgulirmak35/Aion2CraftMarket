Unicode true
!include "FileFunc.nsh"
Var UpdateMode
!define MUI_ICON "..\build\icon.ico"
!define MUI_UNICON "..\build\icon.ico"
!include "MUI2.nsh"
!include "x64.nsh"
!define APP "Aion2 Craft Market"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Aion2CraftMarket"
!define DEST "$LOCALAPPDATA\Programs\Aion2 Craft Market"
Name "${APP} ${VERSION}"
OutFile "Aion2CraftMarket-Setup-${VERSION}-x64.exe"
InstallDir "${DEST}"
RequestExecutionLevel user
SetCompressor zlib

BrandingText "Aion2 Craft Market  ·  ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "${APP} Kurulum"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Burak"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Aion2 Craft Market kurulumu"
!define MUI_WELCOMEPAGE_TEXT "Sürüm ${VERSION} · Windows 64 bit$\r$\n$\r$\nUygulama bu Windows hesabına kurulacak. Masaüstüne ve Başlat menüsüne birer kısayol eklenecek.$\r$\n$\r$\nKuruluma başlamadan önce Aion2 Craft Market açıksa kapatın."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Aion2 Craft Market uygulamasını aç"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Turkish"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Bu sürüm için 64 bit Windows gerekiyor."
    Abort
  ${EndIf}
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE=" $1
  IfErrors normal
  StrCpy $UpdateMode 1
  System::Call 'kernel32::OpenProcess(i 0x100000, i 0, i r1) p.r2'
  StrCmp $2 0 normal
  System::Call 'kernel32::WaitForSingleObject(p r2, i 30000) i.r3'
  System::Call 'kernel32::CloseHandle(p r2)'
  StrCmp $3 0 normal
  Abort
  normal:
  ClearErrors
FunctionEnd
Section
 SetShellVarContext current
 SetOutPath "$INSTDIR"
 !include "payload.nsh"
 SetOutPath "$INSTDIR"
 WriteUninstaller "$INSTDIR\Kaldir.exe"
 ; separate icon file for the shortcuts, so Windows drops an old cached icon
 File "/oname=app.ico" "..\build\icon.ico"
 StrCmp "$INSTDIR" "${DEST}" 0 done
 CreateShortCut "$DESKTOP\${APP}.lnk" "$INSTDIR\${APP}.exe" "" "$INSTDIR\app.ico" 0
 CreateShortCut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${APP}.exe" "" "$INSTDIR\app.ico" 0
 ; refresh the shell icon cache so the shortcuts show the current icon
 ExecWait '"$WINDIR\Sysnative\ie4uinit.exe" -show'
 WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
 WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
 WriteRegStr HKCU "${KEY}" "Publisher" "Burak"
 WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${APP}.exe"
 WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Kaldir.exe"'
 WriteRegDWORD HKCU "${KEY}" "NoModify" 1
 WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
 StrCmp $UpdateMode 1 0 done
 Exec '"$INSTDIR\${APP}.exe"'
 done:
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 StrCmp "$INSTDIR" "${DEST}" 0 files
 Delete "$DESKTOP\${APP}.lnk"
 Delete "$SMPROGRAMS\${APP}.lnk"
 DeleteRegKey HKCU "${KEY}"
 files:
 !include "remove.nsh"
 Delete "$INSTDIR\Kaldir.exe"
 Delete "$INSTDIR\app.ico"
 RMDir "$INSTDIR\locales"
 RMDir "$INSTDIR\resources"
 RMDir "$INSTDIR"
SectionEnd
