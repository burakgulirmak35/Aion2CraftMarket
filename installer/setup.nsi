Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!define APP "Aion2 Craft Market"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Aion2CraftMarket"
!define DEST "$LOCALAPPDATA\Programs\Aion2 Craft Market"
Name "${APP} 0.9.6"
OutFile "Aion2CraftMarket-Setup-0.9.6-x64.exe"
InstallDir "${DEST}"
RequestExecutionLevel user
SetCompressor zlib

BrandingText "Aion2 Craft Market  ·  0.9.6"
VIProductVersion "0.9.6.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "${APP} Kurulum"
VIAddVersionKey "FileVersion" "0.9.6"
VIAddVersionKey "LegalCopyright" "Burak"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Aion2 Craft Market kurulumu"
!define MUI_WELCOMEPAGE_TEXT "Sürüm 0.9.6 · Windows 64 bit$\r$\n$\r$\nUygulama bu Windows hesabına kurulacak. Masaüstüne ve Başlat menüsüne birer kısayol eklenecek.$\r$\n$\r$\nKuruluma başlamadan önce Aion2 Craft Market açıksa kapatın."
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
FunctionEnd
Section
 SetShellVarContext current
 SetOutPath "$INSTDIR"
 !include "payload.nsh"
 SetOutPath "$INSTDIR"
 WriteUninstaller "$INSTDIR\Kaldir.exe"
 StrCmp "$INSTDIR" "${DEST}" 0 done
 CreateShortCut "$DESKTOP\${APP}.lnk" "$INSTDIR\${APP}.exe"
 CreateShortCut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${APP}.exe"
 WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
 WriteRegStr HKCU "${KEY}" "DisplayVersion" "0.9.6"
 WriteRegStr HKCU "${KEY}" "Publisher" "Burak"
 WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${APP}.exe"
 WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Kaldir.exe"'
 WriteRegDWORD HKCU "${KEY}" "NoModify" 1
 WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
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
 RMDir "$INSTDIR\locales"
 RMDir "$INSTDIR\resources"
 RMDir "$INSTDIR"
SectionEnd
