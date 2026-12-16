#define WIN32_LEAN_AND_MEAN
#include <windows.h>

static void showError(const wchar_t *msg) {
    MessageBoxW(NULL, msg, L"Trafficity Mod Manager", MB_OK | MB_ICONERROR);
}

int WINAPI wWinMain(HINSTANCE hInstance, HINSTANCE hPrevInstance, LPWSTR lpCmdLine, int nShowCmd) {
    (void)hInstance;
    (void)hPrevInstance;
    (void)nShowCmd;

    wchar_t rootDir[4096];
    DWORD len = GetModuleFileNameW(NULL, rootDir, (DWORD)(sizeof(rootDir) / sizeof(rootDir[0])));
    if (len == 0 || len >= (DWORD)(sizeof(rootDir) / sizeof(rootDir[0]))) {
        showError(L"Could not resolve launcher path.");
        return 1;
    }

    wchar_t *lastSlash = NULL;
    for (DWORD i = 0; i < len; i++) {
        if (rootDir[i] == L'\\' || rootDir[i] == L'/') {
            lastSlash = &rootDir[i];
        }
    }
    if (!lastSlash) {
        showError(L"Invalid launcher directory.");
        return 1;
    }
    *lastSlash = L'\0';

    const wchar_t *relExe = L"\\bin\\trafficity-mod-manager.exe";
    wchar_t targetExe[4096];
    size_t rootLen = (size_t)(lastSlash - rootDir);
    size_t relLen = 0;
    while (relExe[relLen] != L'\0') relLen++;
    if (rootLen + relLen + 1 >= (sizeof(targetExe) / sizeof(targetExe[0]))) {
        showError(L"Target executable path is too long.");
        return 1;
    }
    for (size_t i = 0; i < rootLen; i++) targetExe[i] = rootDir[i];
    for (size_t i = 0; i <= relLen; i++) targetExe[rootLen + i] = relExe[i];

    size_t argsLen = 0;
    if (lpCmdLine) {
        while (lpCmdLine[argsLen] != L'\0') argsLen++;
    }

    wchar_t cmdLine[8192];
    size_t targetLen = rootLen + relLen;
    size_t pos = 0;
    if (targetLen + argsLen + 4 >= (sizeof(cmdLine) / sizeof(cmdLine[0]))) {
        showError(L"Command line is too long.");
        return 1;
    }
    cmdLine[pos++] = L'"';
    for (size_t i = 0; i < targetLen; i++) cmdLine[pos++] = targetExe[i];
    cmdLine[pos++] = L'"';
    if (argsLen > 0) {
        cmdLine[pos++] = L' ';
        for (size_t i = 0; i < argsLen; i++) cmdLine[pos++] = lpCmdLine[i];
    }
    cmdLine[pos] = L'\0';

    STARTUPINFOW si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof(si));
    ZeroMemory(&pi, sizeof(pi));
    si.cb = sizeof(si);

    if (!CreateProcessW(targetExe, cmdLine, NULL, NULL, FALSE, 0, NULL, rootDir, &si, &pi)) {
        showError(L"Failed to launch bin\\trafficity-mod-manager.exe.\nMake sure the bin\\ folder is intact next to this executable.");
        return 1;
    }

    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return 0;
}
