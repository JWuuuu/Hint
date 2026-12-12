#include "HintCrashMarker.h"
#include <assert.h>
#include <signal.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

// Exercise the installed handler in a child with the signal blocked. Its
// re-raise stays pending so this test never crashes a host or opens a dialog.
static void simulateRun(const char *path, uint8_t expected, int signalNumber) {
    pid_t pid = fork();
    assert(pid >= 0);
    if (pid == 0) {
        assert(signal(SIGFPE, SIG_IGN) != SIG_ERR);
        assert(HintInstallCrashMarker(path) == expected);
        struct sigaction existing;
        assert(sigaction(SIGFPE, NULL, &existing) == 0 && existing.sa_handler == SIG_IGN);
        HintSetCrashScreen(7);
        if (signalNumber) {
            struct sigaction action;
            sigset_t blocked;
            sigfillset(&blocked);
            assert(sigprocmask(SIG_BLOCK, &blocked, NULL) == 0);
            assert(sigaction(signalNumber, NULL, &action) == 0);
            assert(action.sa_handler != SIG_DFL && action.sa_handler != SIG_IGN);
            action.sa_handler(signalNumber);
            assert(sigaction(signalNumber, NULL, &action) == 0 && action.sa_handler == SIG_DFL);
            sigset_t pending;
            assert(sigpending(&pending) == 0 && sigismember(&pending, signalNumber));
        }
        _exit(0);
    }
    int status;
    assert(waitpid(pid, &status, 0) == pid && WIFEXITED(status) && WEXITSTATUS(status) == 0);
    struct stat saved;
    assert(stat(path, &saved) == 0 && saved.st_size == (signalNumber ? 1 : 0));
}

int main(int argc, char *argv[]) {
    assert(argc == 2);
    simulateRun(argv[1], 0, 0);
    simulateRun(argv[1], 0, SIGABRT);
    simulateRun(argv[1], 7, SIGTRAP);
    simulateRun(argv[1], 7, 0);
    simulateRun(argv[1], 0, 0);
}
