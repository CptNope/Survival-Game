"""Encode the rendered comparison frames at 30 frames per second."""
import av
from fractions import Fraction
with av.open('Highlands-comparison.mp4','w',options={'movflags':'+faststart'}) as out:
    stream=out.add_stream('libx264',rate=30)
    stream.width,stream.height=1280,720
    stream.pix_fmt='yuv420p'
    stream.options={'crf':'18','preset':'fast'}
    for i in range(600):
        with av.open(f'checks/reel/{i}.jpg') as source:
            frame=next(source.decode(video=0)).reformat(format='yuv420p')
            frame.time_base=Fraction(1,30)
            frame.pts=i
            frame.pict_type=0
            out.mux(stream.encode(frame))
    out.mux(stream.encode())
with av.open('Highlands-comparison.mp4') as video:
    times=[f.time for f in video.decode(video=0)]
    assert len(times)==600 and all(abs(t-i/30)<.0001 for i,t in enumerate(times))
    print('Decoded',len(times),'frames',video.duration/1e6,'seconds')
