#include <sys/sysctl.h>
#include <sys/time.h>
double processStartMS(void) {
    struct kinfo_proc info = {0};
    size_t size = sizeof(info);
    int query[] = { CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid() };
    if (sysctl(query, 4, &info, &size, NULL, 0) != 0 || !size) return 0;
    struct timeval start = info.kp_proc.p_starttime;
    return 1000.0 * start.tv_sec + start.tv_usec / 1000.0;
}

static double early;
__attribute__((constructor)) static void stamp(void) {
    struct timeval t;
    gettimeofday(&t, NULL);
    early = 1000.0 * t.tv_sec + t.tv_usec / 1000.0;
}

double constructorTimeMS(void) {
    return early;
}
