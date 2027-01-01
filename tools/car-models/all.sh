# Renders every car into fr/. Set PY to a Python that has bpy, numpy, scikit-image and skia-python.
cd "$(dirname "$0")"; mkdir -p fr; export PY="${PY:-python3}"; export T=2; D=$(python3 -c "print(','.join(f'{i*2.5-30:g}' for i in range(25)))"); R=$(python3 -c "print(','.join(f'{i*4.5-36:g}' for i in range(17)))"); F=$(python3 -c "print(','.join(f'f{i*4.5-36:g}' for i in range(17)))")
{ for c in elice c199; do echo "$c $D,side 48"; done; for c in van van2 vortecce rt100 van3; do echo "$c $R 24"; echo "$c $F 24"; done; } | xargs -P2 -L1 sh -c '"$PY" car.py $0 fr/$0 $1 $2 >> log_$0.txt 2>&1'
# Then the wheel maps, which let the game turn the wheels. Pack with pack.py and packwheels.py.
mkdir -p wm; { for c in c199 elice; do echo "$c $D"; done; for c in vortecce rt100 van van2 van3; do echo "$c $R,$F"; done; } | xargs -P2 -L1 sh -c '"$PY" wheelmap.py $0 wm/$0 $1'
