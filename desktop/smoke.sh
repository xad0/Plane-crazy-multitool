#!/bin/sh
# Opens every screen at a wide and a narrow size. Fails if the app exits or panics.
# Needs an X display, xdotool and ImageMagick. APP picks another build.
app=${APP:-./target/debug/pc-multitool-desktop}
mkdir -p target/screenshots
failed=0
for page in 0 1 2 3 4 5 6; do
    PC_MULTITOOL_CONFIG=target/smoke.conf PC_MULTITOOL_SCREEN=$page "$app" >target/app.log 2>&1 &
    pid=$!
    sleep 4
    window=$(xdotool search --name '^PC Multitool$' | head -n 1)
    for size in 1000x700 360x640 1600x900; do
        [ -n "$window" ] && xdotool windowsize "$window" "${size%x*}" "${size#*x}"
        sleep 2
        import -window root "target/screenshots/page$page-$size.png"
    done
    if kill -0 "$pid" 2>/dev/null && [ -n "$window" ] && ! grep -q panicked target/app.log; then
        echo "page $page: ok"
    else
        echo "page $page: FAILED"
        failed=1
    fi
    grep -v '^$' target/app.log | head -n 60
    kill "$pid" 2>/dev/null
    wait "$pid" 2>/dev/null
done
exit $failed
