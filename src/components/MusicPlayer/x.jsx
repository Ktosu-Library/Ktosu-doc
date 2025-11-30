import {useEffect, useRef, useState} from "react";
import style from './x.module.scss';
import baseStyle from '@/style/base.module.scss';
import ColorThief from 'colorthief'
import Loading from "../Loading";
import {getTime} from "@/assets/utils/time-util.js";
import {MapApi} from "@/api/map-api.js";
// import {DeleteOutlined, SyncOutlined, UnorderedListOutlined} from "@ant-design/icons";
// import IconRandomPlay from "@/assets/icon-random-play.svg";

/**
 * @param {[number]} [playList]
 * @param {number} defaultPlay 加载时第几个
 * @param {number} nowPlaying 现在播放第几个
 * @param {function(number)} [onChange] 播放bid
 * @param {function(number[])} [onChangeList] 播放列表
 * @param {function()} onPlay
 * @return {JSX.Element}
 */
export default function ({
                             playList = [],
                             defaultPlay = 0,
                             nowPlaying,
                             onChange,
                             onChangeList,
                             onPlay,
                         }) {
    const canvasDom = useRef(null);
    const audioDom = useRef(null);
    const audioBox = useRef(null);
    const audioSlider = useRef(null);
    const audioSliderFull = useRef(null);
    const colorRef = useRef("#D3D3D347");
    const playListShow = useRef('hidden');
    const [bid, setBid] = useState(playList[defaultPlay]);
    const [audioLoading, setAudioLoading] = useState(true);
    const [playing, setReadyPlaying] = useState(true);
    const [time, setTime] = useState('00:00-00:00');
    const [playInfo, setPlayInfo] = useState("");
    const [hiddenItem, setHiddenItem] = useState(null);

    /**
     * @param {number[]} list
     */
    function setPlayList(list) {
        if (typeof onChangeList === 'function') onChangeList(list);
    }

    /**
     * @typedef {"range" | "loop" | "random"} mode
     */
    const [playNextMode, __setMode] = useState('range');
    /**
     * @type {(value: (((prevState: mode) => mode) | mode)) => void}
     */
    const setNextMode = __setMode;
    const audioSrc = `/api/file/map/song/${bid}`;

    /**
     * @type {AnalyserNode}
     */
    let analyser;
    /**
     * @type {Uint8Array}
     */
    let u8Array;

    let isInit = useRef(false)

    /**
     * @param {HTMLAudioElement} audioEl
     */
    function init(audioEl) {
        const slider = audioSlider.current;
        audioEl.onloadedmetadata = () => {
            slider.max = audioEl.duration;
            audioSliderFull.current.style.removeProperty('--slider-length');
        }
        audioEl.ontimeupdate = () => {
            slider.value = audioEl.currentTime;
            const len = audioEl.currentTime / audioEl.duration
            if (!isNaN(len)) {
                audioSliderFull.current.style.setProperty('--slider-length', len);
                const length = getTime(audioEl.duration);
                const now = getTime(audioEl.currentTime);
                setTime(`${now}-${length}`);
            } else {
                audioSliderFull.current.style.removeProperty('--slider-length');
            }
        }
        slider.oninput = () => {
            if (!isNaN(audioEl.duration)) {
                audioEl.currentTime = slider.value;
                const len = audioEl.currentTime / audioEl.duration
                audioSliderFull.current.style.setProperty('--slider-length', len);
            } else {
                slider.value = 0;
                audioSliderFull.current.style.removeProperty('--slider-length');
            }
        }

        audioEl.addEventListener('play', () => {
            setReadyPlaying(false);
            if (isInit.current) {
                show.current = true;
                update();
                return;
            }
            const audioContext = new AudioContext();
            analyser = audioContext.createAnalyser();
            analyser.fftSize = 256;
            u8Array = new Uint8Array(analyser.frequencyBinCount);
            const score = audioContext.createMediaElementSource(audioEl);
            score.connect(analyser);
            analyser.connect(audioContext.destination);
            isInit.current = true;
            update();
        })

        audioEl.addEventListener("pause", () => {
            show.current = false;
            setReadyPlaying(true);
        });
    }

    let show = useRef(true);

    function update() {
        if (show.current) requestAnimationFrame(update);
        analyser.getByteFrequencyData(u8Array);
        draw();
    }

    function draw() {
        /**
         * @type {HTMLCanvasElement}
         */
        const canvas = canvasDom.current;
        const ctx = canvas.getContext('2d');
        const lineWidth = canvas.width / (u8Array.length * 0.8);
        let offset = 0;
        ctx.fillStyle = colorRef.current;
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.moveTo(0, canvas.height);
        ctx.beginPath()
        ctx.lineTo(0, canvas.height);
        for (const height of u8Array) {
            const rh = canvas.height * height / 255
            ctx.lineTo(offset, canvas.height - rh)
            offset += lineWidth;
            if (offset > canvas.width) break
        }
        ctx.lineTo(offset, canvas.height);

        ctx.closePath();
        ctx.fill();
    }

    function onAudioLoadStart(e) {
        setAudioLoading(true);
    }

    function onAudioLoadEnd(e) {
        setAudioLoading(false);
        setReadyPlaying(true);
    }

    function setBackground(bid) {
        function errorCatch() {
            /**
             * @type {HTMLDivElement}
             */
            const d = audioBox.current;
            d.style.removeProperty('--bg');
            d.style.removeProperty('--color-main-border');
            d.style.removeProperty('--color-main-border-hover');
            setTime("00:00");
        }

        if (bid <= 0) {
            errorCatch();
            return;
        }
        const imageSrc = `/api/file/map/bg/${bid}`;
        /**
         * @type HTMLDivElement
         */
        const box = audioBox.current;
        box.style.setProperty('--bg', `url(${imageSrc})`);
        getColorGroup(imageSrc, 3).then((colorList) => {
            if (colorList.length === 2) {
                const [
                    [c1r, c1g, c1b],
                    [c2r, c2g, c2b],
                ] = colorList;
                colorRef.current = `rgba(${c1r},${c1g},${c1b}, 0.3)`
                audioBox.current.style.setProperty('--color-main-border-hover', `rgb(${c2r},${c2g},${c2b})`);
                audioBox.current.style.setProperty('--color-main-border', `rgb(${c1r},${c1g},${c1b})`);
                return
            }
            const [
                [c1r, c1g, c1b],
                [c2r, c2g, c2b],
                [c3r, c3g, c3b]
            ] = colorList;
            colorRef.current = `rgba(${c3r},${c3g},${c3b}, 0.3)`
            audioBox.current.style.setProperty('--color-main-border-hover', `rgb(${c2r},${c2g},${c2b})`);
            audioBox.current.style.setProperty('--color-main-border', `rgb(${c1r},${c1g},${c1b})`);

        }).catch(() => {
            errorCatch();
        })
    }

    function setMapInfo(bid) {
        if (bid <= 0) {
            setPlayInfo("");
            return
        }
        MapApi.getMapInfo(bid).then(v => {
            const setInfo = v.data.beatmapset;
            setPlayInfo(`${setInfo.title}-${setInfo.artist}`)
        });
    }

    function nextPlay(playList, nextMode) {
        if (playList.length <= 0) {
            return;
        }
        let nextBid;
        switch (nextMode) {
            case "range" : {
                const index = playList.indexOf(bid);
                if (index < 0 || index === playList.length - 1) {
                    nextBid = playList[0];
                } else {
                    nextBid = playList[index + 1];
                }
                break;
            }
            case "random": {
                if (playList.length > 1) {
                    nextBid = playList.filter((v) => v !== bid)[Math.floor((Math.random() * (playList.length - 1)))]
                    break;
                }
            }
            case "loop": {
                audioDom.current.currentTime = 0;
                audioDom.current.play();

                return;
            }
        }
        setBid(nextBid);
    }

    function nextMode(mode) {
        switch (mode) {
            case "range" : {
                return setNextMode('random');
            }
            case "random": {
                return setNextMode('loop');
            }
            case "loop": {
                return setNextMode('range');
            }
        }
    }

    function getPlayModeIcon(mode) {
        switch (mode) {
            case "range" : {
                return <UnorderedListOutlined/>;
            }
            case "random": {
                return <img alt={"random"} src={IconRandomPlay}/>;
            }
            case "loop": {
                return <SyncOutlined/>;
            }
        }
    }

    /**
     * @param {ChangeEvent<HTMLInputElement>} event
     */
    function handleChangePlay(event) {
        const nextStatus = event.target.checked;
        setReadyPlaying(nextStatus);
        if (bid <= 0) {
            audioDom.current.pause();
            /**
             * @type {HTMLCanvasElement}
             */
            const canvas = canvasDom.current;
            canvas.getContext('2d')
                .clearRect(0, 0, canvas.width, canvas.height);
            return
        }
        if (!nextStatus) {
            audioDom.current.play();
        } else {
            audioDom.current.pause();
        }
    }

    /**
     * @param {'show'|'hidden'|null} [show]
     */
    function animation(show) {
        const divBox = document.querySelector(`.${style.audioList}`);
        const divItem = document.querySelector(`.${style.audioListItem}`);
        if (show) {
            playListShow.current = show;
            boxAnimation(divBox, divItem, show);
        } else {
            boxAnimation(divBox, divItem, playListShow.current);
        }
    }

    useEffect(() => {
        init(audioDom.current);
        return () => {
            show.current = false
        }
    }, []);

    useEffect(() => {
        setBackground(bid);
        setMapInfo(bid);
        if (bid === 0) {
            return
        }
        audioDom.current
            .play()
            .then(() => {
                setReadyPlaying(false);
            });
    }, [bid]);

    useEffect(() => {
        console.log(playList, bid)
        animation();
    }, [playList]);

    let errDom = null;
    if (audioLoading) errDom = <Loading/>;
    if (bid === 0) errDom = null;

    return <>
        <div className={style.musicCard}>
            <div className={style.loadingBox}>
                {errDom}
            </div>
            <div ref={audioBox} className={style.audioBox}>
                <div className={style.audioBoxBackground}/>
                <audio ref={audioDom} src={audioSrc}
                       onLoadStart={onAudioLoadStart}
                       onLoadedMetadata={onAudioLoadEnd}
                       onEnded={() => {
                           nextPlay(playList, playNextMode)
                       }}
                />
                <canvas ref={canvasDom} className={style.canvas}/>
                <div ref={audioSliderFull} className={style.slider}/>
                <input type="range" ref={audioSlider}
                       className={style.progressBar}
                       min={0} max={100} defaultValue={0}/>
                <div className={style.controller}>
                    <div/>
                    <label className={style.playButton}>
                        <input type="checkbox"
                               checked={playing}
                               onChange={handleChangePlay}/>
                    </label>
                    <div/>
                </div>
            </div>
            <div className={style.audioList}
                 onMouseEnter={() => animation('show')}
                 onMouseLeave={() => animation('hidden')}>
                <div className={style.audioInfoNow}>
                    <div className={`${style.audioInfoNowTitle} ${style.scrollWrap}`}>
                        <span className={style.scrollItem}>{playInfo}</span>
                    </div>
                    <div className={style.audioInfoNowMode} onClick={() => nextMode(playNextMode)}>
                        {getPlayModeIcon(playNextMode)}
                    </div>
                    <div className={style.audioInfoNowTime}>
                        {time}
                    </div>
                </div>
                <div className={style.audioListItem}>
                    {playList.map((id, index) => {
                        return <div key={index}
                                    data-id={id}
                                    className={
                                        `${bid === id ? style.now : ""} ${hiddenItem === id ? baseStyle.hide : baseStyle.show}`
                                    }
                                    onClick={() => setBid(id)}
                                    onTransitionEnd={() => {
                                        setPlayList(playList.filter(e => e !== hiddenItem));
                                        setHiddenItem(null);
                                    }}>
                            <span>{id}</span>
                            <div>
                                <DeleteOutlined onClick={() => setHiddenItem(id)}/>
                            </div>
                        </div>
                    })}
                </div>
            </div>
        </div>
    </>
}

/**
 * 获取两个颜色
 * @param {string} url
 * @param {number} n 2-20 之间
 * @return {Promise<[[number]]>}
 */
async function getColorGroup(url, n = 2) {
    const colorThief = new ColorThief();
    const sourceImage = document.createElement("img");
    sourceImage.src = url;
    return await new Promise((resolve) => {
        if (sourceImage.complete) {
            const palette = colorThief.getPalette(sourceImage, n, 10);
            resolve(palette);
        } else {
            sourceImage.addEventListener('load', () => {
                const palette = colorThief.getPalette(sourceImage, 2, 10);
                resolve(palette);
            });
        }
    })

}

/**
 * @param {HTMLDivElement} box
 * @param {HTMLDivElement} listBox
 * @param {'show'|'hidden'} show
 */
function boxAnimation(box, listBox, show) {
    if (!box || !listBox) {
        return;
    }
    const countItem = Math.min(5, listBox.childElementCount);
    let itemHeight;
    if (countItem === 0) {
        itemHeight = 0;
    } else {
        itemHeight = listBox.firstChild.getBoundingClientRect().height;
    }
    const hFrom = box.firstChild.getBoundingClientRect().height;
    const hTo = hFrom + countItem * itemHeight;

    const parentKeyframes = [
        {
            height: box.parentElement.getBoundingClientRect().height + 'px',
        },
        {
            height: show === "show" ?
                `calc(12rem + ${countItem * itemHeight}px)` :
                '12rem',
        }
    ]
    box.parentElement.animate(parentKeyframes, {fill: 'forwards', duration: 100});
    const keyframes = [
        {
            transformX: show === "show" ? hFrom + 'px' : hTo + 'px',
        },
        {
            transformX: show === "show" ? hTo + 'px' : hFrom + 'px',
        }
    ]
    box.animate(keyframes, {fill: 'forwards', duration: 100});

}


/**
 * 移动进度条滑块
 * @param {number} x 进度
 * @param {boolean} isAbsolute 是否为绝对位置, 否则为百分比
 */
function moveProgressBlock(x, isAbsolute = false) {
    /**
     * @type {HTMLDivElement}
     */
    const block = progressBlock.current
    const rect = block.getBoundingClientRect();
    const initX = rect.left + rect.width / 2;
    let moveX;
    block.getAnimations().forEach(animation => animation.cancel());
    if (isAbsolute) {
        moveX = x;
    } else {
        x = Math.min(1, Math.max(0, x));
        const length = block.parentNode.clientWidth;
        moveX = length * x;
    }
    const keyframes = [
        {
            transform: `translateX(${initX}px)`
        },
        {
            transform: `translateX(${moveX}px)`
        }
    ];
    block.animate(keyframes, {
        fill: "forwards",
        duration: 300
    });
}
