#include "HintCrashMarker.h"
#include <fcntl.h>
#include <signal.h>
#include <unistd.h>

static volatile sig_atomic_t marker = -1;
static volatile sig_atomic_t currentScreen = 1; // launch

void HintSetCrashScreen(uint8_t screen) {
    currentScreen = screen;
}

static void markCrash(int number) {
    // Only async-signal-safe operations here. No stack, exception or user data.
    uint8_t screen = (uint8_t)currentScreen;
    (void)write(marker, &screen, sizeof screen);
    // Let the system handle the original fatal signal, including SIGTRAP.
    struct sigaction reset = {0};
    reset.sa_handler = SIG_DFL;
    sigemptyset(&reset.sa_mask);
    sigaction(number, &reset, NULL);
    raise(number);
}

uint8_t HintInstallCrashMarker(const char *path) {
    if (marker >= 0) return 0;
    int fd = open(path, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600);
    if (fd < 0) return 0;

    uint8_t previous = 0;
    (void)pread(fd, &previous, sizeof previous, 0);
    if (ftruncate(fd, 0) != 0) {
        close(fd);
        return 0;
    }
    marker = fd;

    struct sigaction action = {0};
    action.sa_handler = markCrash;
    sigfillset(&action.sa_mask);
    const int fatal[] = { SIGABRT, SIGBUS, SIGFPE, SIGILL, SIGSEGV, SIGTRAP };
    for (unsigned i = 0; i < sizeof fatal / sizeof fatal[0]; i++) {
        struct sigaction existing;
        if (sigaction(fatal[i], NULL, &existing) == 0 && existing.sa_handler == SIG_DFL) {
            sigaction(fatal[i], &action, NULL);
        }
    }
    return previous;
}
