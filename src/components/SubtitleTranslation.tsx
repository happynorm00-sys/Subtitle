import React, { useState, useEffect, useRef } from 'react';
import { collection, getDocs, addDoc, serverTimestamp, where, deleteDoc, doc, query } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { LoginModal } from './LoginModal';
import { ProfileModal } from './ProfileModal';
import type { ProfileModalRef } from './ProfileModal';
import movieSubtitlesData from '../assets/movie_subtitles.json';

// YouTube iframe CSS 전역 스타일 추가
const injectYouTubeCSS = () => {
  const style = document.createElement('style');
  style.textContent = `
    #youtube-player iframe {
      width: 100% !important;
      height: 100% !important;
      position: absolute !important;
      top: 0 !important;
      left: 0 !important;
      object-fit: cover !important;
    }
  `;
  document.head.appendChild(style);
};

// YouTube API 타입 정의
declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

// 타입 정의
interface VocabularyQuiz {
  quiz_type: string;
  text_cn: string;
  tokens: string[];
}

interface Vocabulary {
  word: string;
  meaning: string;
  pinyin: string;
  example: string;
  quiz?: VocabularyQuiz;
}

interface SubtitleItem {
  id: string;
  line: number;
  start_time: string;
  end_time: string;
  text_cn: string;
  text_kr: string;
  vocabulary?: Vocabulary[];
  userTranslation?: string;
  completed?: boolean;
}

interface TourStep {
  id: string;
  title: string;
  description: string;
  targetSelector: string;
  padding?: number;
}

// 전체 자막 데이터를 JSON 파일에서 로드

const SubtitleTranslation: React.FC = () => {
  const [subtitles, setSubtitles] = useState<SubtitleItem[]>([]);
  const [currentSubtitleIndex, setCurrentSubtitleIndex] = useState(0);
  const [displaySubtitleIndex, setDisplaySubtitleIndex] = useState<number | null>(0);
  const [userTranslation, setUserTranslation] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLearningMode, setIsLearningMode] = useState(true);
  const [showHint, setShowHint] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [loopStartTime, setLoopStartTime] = useState(0);
  const [loopEndTime, setLoopEndTime] = useState(0);
  const [loopInterval, setLoopInterval] = useState<NodeJS.Timeout | null>(null); // 반복 인터벌 추가
  const [player, setPlayer] = useState<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0); // 현재 재생 시간 추가
  const [syncOffset, setSyncOffset] = useState(4.7); // 기존 웹앱과 동일한 4.7초로 복원
  const [showChineseText, setShowChineseText] = useState(true); // 중국어 표시 옵션
  const [liveTranslation, setLiveTranslation] = useState(''); // 실시간 번역 미리보기
  const [showKoreanAnswer, setShowKoreanAnswer] = useState(false); // 한국어 정답 표시 옵션
  const [characterCount, setCharacterCount] = useState(0); // 글자 수 카운터 추가
  const [showShortcuts, setShowShortcuts] = useState(false); // 단축키 도움말 표시 상태
  const [playbackRate, setPlaybackRate] = useState(1); // 재생 속도 상태 추가
  const [aiEvaluation, setAiEvaluation] = useState<any>(null); // AI 평가 결과
  const [isEvaluating, setIsEvaluating] = useState(false); // AI 평가 진행 중 상태
  
  // 인증 관련
  const { currentUser } = useAuth();
  
  // 모달 상태
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const profileModalRef = useRef<ProfileModalRef | null>(null);
  
  // 튜토리얼 관련 상태
  const [showTutorial, setShowTutorial] = useState(false);
  const [tutorialCompleted, setTutorialCompleted] = useState(false);
  const [currentTutorialStep, setCurrentTutorialStep] = useState(0);
  const [tutorialTargetElement, setTutorialTargetElement] = useState<HTMLElement | null>(null);
  const [tutorialStartScrollY, setTutorialStartScrollY] = useState(0);
  const tutorialOverlayRef = useRef<HTMLDivElement>(null);

  // 튜토리얼 단계 정의
  const tutorialSteps: TourStep[] = [
    {
      id: 'video-section',
      title: '영화 화면',
      description: '여기서 영화를 보면서 자막 연습을 합니다. 재생/일시정지, 구간반복 등의 기능을 사용할 수 있어요.',
      targetSelector: '#youtube-player',
      padding: 20
    },
    {
      id: 'subtitle-panel',
      title: '원문 및 번역',
      description: '원문(중국어)과 정답 번역(한국어)을 확인할 수 있습니다. "보기" 버튼을 눌러 정답을 확인해보세요.',
      targetSelector: '.subtitle-content-area',
      padding: 15
    },
    {
      id: 'translation-input',
      title: '번역 입력',
      description: '여기에 번역을 입력하세요. 글자수는 자막 길이를 고려한 지표입니다. AI평가받기 버튼으로 번역 품질을 확인할 수 있어요.',
      targetSelector: '.translation-input-area',
      padding: 15
    },
    {
      id: 'subtitle-guide',
      title: '자막 가이드',
      description: '자막 번역의 핵심 원칙들을 확인할 수 있습니다. 길이 제한, 자연스러움, 구어체 사용 등을 기억하세요.',
      targetSelector: '.subtitle-guide',
      padding: 15
    }
  ];

  // YouTube iframe API 로드 및 플레이어 초기화
  useEffect(() => {
    console.log('현재 URL:', window.location.origin);
    console.log('YouTube API 초기화 시작');
    
    // CSS 주입
    injectYouTubeCSS();
    
    const initializeYouTubePlayer = () => {
      console.log('YouTube Player 초기화 시도...');
      console.log('window.YT:', window.YT);
      
      if (window.YT && window.YT.Player) {
        try {
          const newPlayer = new window.YT.Player('youtube-player', {
            height: '100%',
            width: '100%',
            videoId: 'K9LGQu3QnpU', // 실제 비디오 ID로 교체하세요
            playerVars: {
              autoplay: 0,
              controls: 1,
              modestbranding: 1,
              rel: 0,
              iv_load_policy: 3,
              cc_load_policy: 0, // YouTube 기본 자막 끄기
              origin: window.location.origin,
              enablejsapi: 1, // JS API 활성화
              fs: 0, // 전체화면 비활성화
              disablekb: 1 // 키보드 비활성화
            },
            events: {
              onReady: (event: any) => {
                console.log('YouTube player ready!', event.target);
                setPlayer(event.target);
                
                // 플레이어 로드 후 iframe 크기 강제 조정
                setTimeout(() => {
                  const iframe = document.querySelector('#youtube-player iframe') as HTMLElement;
                  if (iframe) {
                    iframe.style.setProperty('width', '100%', 'important');
                    iframe.style.setProperty('height', '100%', 'important');
                    iframe.style.setProperty('position', 'absolute', 'important');
                    iframe.style.setProperty('top', '0', 'important');
                    iframe.style.setProperty('left', '0', 'important');
                  }
                  
                  // 플레이어 준비 후 초기 자막 동기화 시도
                  if (subtitles.length > 0) {
                    try {
                      const time = event.target.getCurrentTime();
                      const syncedTime = time + syncOffset;
                      const foundIndex = getCurrentDisplaySubtitleIndex(syncedTime);
                      setDisplaySubtitleIndex(foundIndex);
                      if (foundIndex !== null) {
                        setCurrentSubtitleIndex(foundIndex);
                      }
                    } catch (err) {
                      console.log('초기 동기화 오류:', err);
                    }
                  }
                }, 500);
              },
              onStateChange: (event: any) => {
                console.log('Player state changed:', event.data);
                setIsPlaying(event.data === window.YT.PlayerState.PLAYING);
                
                // 상태 변경 시에도 시간 체크 및 자막 동기화
                setTimeout(() => {
                  try {
                    const time = event.target.getCurrentTime();
                    const syncedTime = time + syncOffset;
                    setCurrentTime(syncedTime);
                    const foundIndex = getCurrentDisplaySubtitleIndex(syncedTime);
                    setDisplaySubtitleIndex(foundIndex);
                    if (foundIndex !== null) {
                      setCurrentSubtitleIndex(foundIndex);
                    }
                  } catch (error) {
                    console.error('상태 변경 시 자막 동기화 오류:', error);
                  }
                }, 100);
                
                // 영상 종료 시 반복 재생 (기존 웹앱 방식)
                if (event.data === window.YT.PlayerState.ENDED && isLooping) {
                  console.log('영상 종료 - 구간반복 중이므로 다시 재생');
                  setTimeout(() => {
                    event.target.seekTo(loopStartTime, true);
                    event.target.playVideo();
                  }, 100);
                }
              },
              onError: (event: any) => {
                console.error('YouTube player error:', event.data);
                // 에러 코드 설명
                const errorMessages: { [key: number]: string } = {
                  2: '비디오 ID가 잘못되었습니다.',
                  5: 'HTML5 플레이어 오류입니다.',
                  100: '비디오를 찾을 수 없습니다.',
                  101: '비디오 소유자가 임베드를 허용하지 않습니다.',
                  150: '비디오 소유자가 임베드를 허용하지 않습니다.'
                };
                alert(`YouTube 에러: ${errorMessages[event.data] || '알 수 없는 오류'} (코드: ${event.data})`);
              }
            }
          });
          console.log('YouTube Player 생성 완료');
        } catch (error) {
          console.error('YouTube Player 생성 실패:', error);
        }
      } else {
        console.log('YouTube API가 아직 준비되지 않았습니다.');
      }
    };

    // YouTube API 스크립트 로드
    const loadYouTubeAPI = () => {
      if (!window.YT) {
        console.log('YouTube API 스크립트 로드 중...');
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.head.appendChild(tag);
        
        // API 로드 완료 콜백
        window.onYouTubeIframeAPIReady = () => {
          console.log('YouTube API 로드 완료!');
          setTimeout(initializeYouTubePlayer, 200); // 약간의 지연으로 안정성 확보
        };
      } else {
        console.log('YouTube API가 이미 로드되어 있습니다.');
        initializeYouTubePlayer();
      }
    };

    // DOM이 완전히 준비된 후 실행
    const timer = setTimeout(() => {
      console.log('DOM 준비 완료, YouTube API 로드 시작');
      const playerElement = document.getElementById('youtube-player');
      console.log('Player element found:', playerElement);
      loadYouTubeAPI();
    }, 1000); // 1초로 지연 증가
    
    return () => {
      clearTimeout(timer);
      if (player && player.destroy) {
        console.log('YouTube Player 정리 중...');
        player.destroy();
      }
    };
  }, []);

  // JSON 파일에서 자막 데이터 로드
  useEffect(() => {
    const loadSubtitles = () => {
      try {
        setLoading(true);
        
        const subtitleData: SubtitleItem[] = movieSubtitlesData.map((item: any, index: number) => ({
          id: `subtitle_${index}`,
          line: item.line || index + 1,
          start_time: item.start_time || '',
          end_time: item.end_time || '',
          text_cn: item.text_cn || '',
          text_kr: item.text_kr || '',
          vocabulary: item.vocabulary || [],
          userTranslation: '',
          completed: false
        }));
        
        console.log(`총 ${subtitleData.length}개 자막 로드 완료`);
        console.log('자막 샘플:', subtitleData.slice(0, 3));
        
        setSubtitles(subtitleData);
        setLoading(false);
      } catch (err) {
        console.error('Error loading subtitles:', err);
        setError('자막 데이터를 불러오는데 실패했습니다.');
        setLoading(false);
      }
    };

    loadSubtitles();
  }, []);

  // 자막 데이터 로드 후 초기 동기화
  useEffect(() => {
    if (player && subtitles.length > 0) {
      try {
        const time = player.getCurrentTime();
        const syncedTime = time + syncOffset;
        const foundIndex = getCurrentDisplaySubtitleIndex(syncedTime);
        setDisplaySubtitleIndex(foundIndex);
        if (foundIndex !== null) {
          setCurrentSubtitleIndex(foundIndex);
        }
      } catch (error) {
        console.error('초기 자막 동기화 오류:', error);
      }
    }
  }, [player, subtitles]);

  // 현재 자막 변경시 사용자 번역 및 실시간 미리보기 초기화
  useEffect(() => {
    if (subtitles[currentSubtitleIndex]) {
      const currentTranslation = subtitles[currentSubtitleIndex].userTranslation || '';
      setUserTranslation(currentTranslation);
      setLiveTranslation(currentTranslation); // 실시간 미리보기도 동기화
      setCharacterCount(currentTranslation.length); // 글자 수 업데이트
      setShowHint(false);
    }
  }, [currentSubtitleIndex, subtitles]);

  // 영상 시간 업데이트 및 자막 동기화 (기존 웹앱과 동일한 방식)
  useEffect(() => {
    let interval: NodeJS.Timeout;
    
    if (player && subtitles.length > 0) {
      interval = setInterval(() => {
        try {
          // 실제 영상 시간 (싱크 오프셋 적용하지 않음)
          const actualVideoTime = player.getCurrentTime();
          
          // 자막 동기화용 시간 (싱크 오프셋 적용)
          const syncedTime = actualVideoTime + syncOffset;
          setCurrentTime(syncedTime);

          // 화면 표시용 자막 인덱스 업데이트 (end_time 지나면 null로 설정)
          const displayIndex = getCurrentDisplaySubtitleIndex(syncedTime);
          if (displayIndex !== displaySubtitleIndex) {
            setDisplaySubtitleIndex(displayIndex);
            if (displayIndex !== null) {
              console.log(`자막 표시 변경: ${displaySubtitleIndex} -> ${displayIndex}, 시간: ${syncedTime.toFixed(2)}초`);
            } else {
              console.log(`자막 숨김: 시간 ${syncedTime.toFixed(2)}초`);
            }
          }
          
          // 편집용 현재 자막 인덱스 업데이트 (유효한 자막이 있을 때만)
          if (displayIndex !== null && displayIndex !== currentSubtitleIndex) {
            console.log(`편집 자막 변경: ${currentSubtitleIndex} -> ${displayIndex}, 시간: ${syncedTime.toFixed(2)}초`);
            setCurrentSubtitleIndex(displayIndex);
          }
        } catch (error) {
          console.error('시간 업데이트 오류:', error);
        }
      }, 100); // 기존 웹앱과 동일한 100ms
    }
    
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [player, subtitles.length, currentSubtitleIndex, displaySubtitleIndex, syncOffset]);

  // 컴포넌트 언마운트 시 인터벌 정리
  useEffect(() => {
    return () => {
      if (loopInterval) {
        clearInterval(loopInterval);
      }
    };
  }, [loopInterval]);

  // 튜토리얼 관련 useEffect
  useEffect(() => {
    if (!showTutorial) return;

    const delay = 100;
    const timer = setTimeout(() => {
      const target = document.querySelector(tutorialSteps[currentTutorialStep]?.targetSelector) as HTMLElement;
      setTutorialTargetElement(target);

      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [showTutorial, currentTutorialStep, tutorialSteps]);

  useEffect(() => {
    if (!showTutorial) {
      setCurrentTutorialStep(0);
    }
  }, [showTutorial]);

  // 튜토리얼 완료 상태 확인 및 자동 시작
  useEffect(() => {
    const completed = localStorage.getItem('subtitle-tutorial-completed') === 'true';
    setTutorialCompleted(completed);
    
    // 튜토리얼이 완료되지 않았다면 자동으로 시작
    if (!completed) {
      // 페이지 로드 후 약간의 지연을 두고 튜토리얼 시작
      const timer = setTimeout(() => {
        startTutorial(); // startTutorial 함수 호출로 변경
      }, 1000);
      
      return () => clearTimeout(timer);
    }
  }, []);

  // 키보드 단축키 핸들러
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Textarea에 포커스가 있을 때는 단축키 비활성화 (텍스트 입력 우선)
      const activeElement = document.activeElement;
      if (activeElement && (activeElement.tagName === 'TEXTAREA' || activeElement.tagName === 'INPUT')) {
        // Escape 키만 예외적으로 처리 (포커스 해제)
        if (e.key === 'Escape') {
          (activeElement as HTMLElement).blur();
        }
        return;
      }

      // 단축키 처리
      switch (e.key) {
        case ' ': // 스페이스바 - 재생/일시정지
          e.preventDefault();
          togglePlayPause();
          break;
        case 'ArrowLeft': // 왼쪽 화살표 - 이전 자막
          e.preventDefault();
          goToPrevious();
          break;
        case 'ArrowRight': // 오른쪽 화살표 - 다음 자막
          e.preventDefault();
          goToNext();
          break;
        case 'r': // R키 - 구간반복
        case 'R':
          e.preventDefault();
          handleLoopCurrentSection();
          break;
        case 'h': // H키 - 힌트 토글
        case 'H':
          e.preventDefault();
          handleShowHint();
          break;
        case 'k': // K키 - 한국어 정답 토글
        case 'K':
          e.preventDefault();
          setShowKoreanAnswer(!showKoreanAnswer);
          break;
        case 'Enter': // 엔터키 - 번역 제출
          if (e.ctrlKey || e.metaKey) { // Ctrl+Enter 또는 Cmd+Enter
            e.preventDefault();
            handleSubmitTranslation();
          }
          break;
        case 'f': // F키 - 번역 입력창에 포커스
        case 'F':
          e.preventDefault();
          const textarea = document.querySelector('textarea') as HTMLTextAreaElement;
          if (textarea) {
            textarea.focus();
          }
          break;
        case '?': // ?키 - 단축키 도움말 토글
          e.preventDefault();
          setShowShortcuts(!showShortcuts);
          break;
        default:
          break;
      }
    };

    // 키보드 이벤트 리스너 등록
    document.addEventListener('keydown', handleKeyDown);

    // 정리 함수
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPlaying, currentSubtitleIndex, subtitles.length, showKoreanAnswer, showShortcuts, userTranslation]);

  // 기존 웹앱과 동일한 간단한 자막 검색
  const findSubtitleByTimeSimple = (currentTimeSeconds: number): number => {
    for (let i = 0; i < subtitles.length; i++) {
      const startTime = parseTimeToSeconds(subtitles[i].start_time);
      const endTime = parseTimeToSeconds(subtitles[i].end_time);
      
      if (currentTimeSeconds >= startTime && currentTimeSeconds <= endTime) {
        return i;
      }
    }
    return -1;
  };

  // 현재 시간에 표시될 자막 인덱스 (null이면 자막 숨김)
  const getCurrentDisplaySubtitleIndex = (currentTimeSeconds: number): number | null => {
    const foundIndex = findSubtitleByTimeSimple(currentTimeSeconds);
    return foundIndex !== -1 ? foundIndex : null;
  };

  // 재생/일시정지 토글
  const togglePlayPause = () => {
    if (player) {
      if (isPlaying) {
        player.pauseVideo();
      } else {
        player.playVideo();
      }
    }
  };

  // 이전/다음 자막으로 이동 (영상 시간도 함께 이동)
  const goToPrevious = () => {
    if (currentSubtitleIndex > 0) {
      const newIndex = currentSubtitleIndex - 1;
      setCurrentSubtitleIndex(newIndex);
      
      // 영상 시간 이동 (초 단위로 변환)
      if (player && subtitles[newIndex]) {
        const timeInSeconds = parseTimeToSeconds(subtitles[newIndex].start_time);
        player.seekTo(timeInSeconds, true);
      }
    }
  };

  const goToNext = () => {
    if (currentSubtitleIndex < subtitles.length - 1) {
      const newIndex = currentSubtitleIndex + 1;
      setCurrentSubtitleIndex(newIndex);
      
      // 영상 시간 이동
      if (player && subtitles[newIndex]) {
        const timeInSeconds = parseTimeToSeconds(subtitles[newIndex].start_time);
        player.seekTo(timeInSeconds, true);
      }
    }
  };

  // 시간 문자열을 초 단위로 변환 (HH:MM:SS 또는 MM:SS -> seconds)
  const parseTimeToSeconds = (timeString: string): number => {
    if (!timeString) return 0;
    
    // 쉼표를 점으로 변환 (00:00:14,878 -> 00:00:14.878)
    const cleanedTime = timeString.replace(',', '.');
    const parts = cleanedTime.split(':');
    
    if (parts.length === 3) {
      // HH:MM:SS.ms 형식
      const hours = parseInt(parts[0]) || 0;
      const minutes = parseInt(parts[1]) || 0;
      const secondsWithMs = parseFloat(parts[2]) || 0;
      return hours * 3600 + minutes * 60 + secondsWithMs;
    } else if (parts.length === 2) {
      // MM:SS 형식
      const minutes = parseInt(parts[0]) || 0;
      const seconds = parseFloat(parts[1]) || 0;
      return minutes * 60 + seconds;
    }
    
    return 0;
  };

  // 시간을 "MM:SS" 형식으로 포맷팅
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // 번역 제출 함수 (로그인 필수)
  const handleSubmitTranslation = async () => {
    if (!subtitles[currentSubtitleIndex] || !userTranslation.trim()) {
      alert('번역을 입력해주세요.');
      return;
    }

    // 로그인 체크
    if (!currentUser) {
      alert('번역을 저장하려면 로그인이 필요합니다. 상단의 "로그인" 버튼을 눌러주세요.');
      return;
    }

    // 로컬 상태 업데이트
    const updatedSubtitles = [...subtitles];
    updatedSubtitles[currentSubtitleIndex] = {
      ...updatedSubtitles[currentSubtitleIndex],
      userTranslation: userTranslation,
      completed: true
    };
    setSubtitles(updatedSubtitles);

    // Firebase에 번역 데이터 저장
    try {
      const translationData = {
        userId: currentUser.uid,
        subtitleId: subtitles[currentSubtitleIndex].id,
        originalText: subtitles[currentSubtitleIndex].text_cn,
        translation: userTranslation,
        timestamp: serverTimestamp(),
        accuracy: 0, // AI 평가 결과가 있으면 업데이트
        // 영화 타임스탬프 추가
        startTime: subtitles[currentSubtitleIndex].start_time,
        endTime: subtitles[currentSubtitleIndex].end_time
      };
      
      // AI 평가 결과가 있으면 정확도 추가
      if (aiEvaluation) {
        // AI 평가에서 정확도 점수 추출 (간단한 파싱)
        const accuracyMatch = aiEvaluation.match(/정확성.*?\[(\d+)\/5\]/);
        if (accuracyMatch) {
          const accuracyScore = parseInt(accuracyMatch[1]);
          translationData.accuracy = (accuracyScore / 5) * 100; // 5점 만점을 100점으로 변환
        }
      }
      
      const docRef = await addDoc(collection(db, 'userTranslations'), translationData);
      console.log('번역이 Firebase에 저장되었습니다. 문서 ID:', docRef.id);
      console.log('저장된 데이터:', translationData);
      
      // 프로필 모달이 열려있다면 번역 목록 새로고침
      if (showProfileModal && profileModalRef.current) {
        profileModalRef.current.refreshTranslations();
      }
    } catch (error) {
      console.error('번역 저장 오류:', error);
      alert('번역 저장 중 오류가 발생했습니다.');
      return;
    }

    alert('번역이 저장되었습니다!');
    
    // 모든 자막이 완료되었는지 확인
    const allCompleted = updatedSubtitles.every(s => s.completed);
    if (allCompleted) {
      // 학습 결과 저장 - 임시 비활성화
      // await saveStudyResults();
      alert('🎉 모든 자막 번역이 완료되었습니다!');
    }
    
    // 다음 자막으로 자동 이동
    if (currentSubtitleIndex < subtitles.length - 1) {
      setTimeout(() => {
        setCurrentSubtitleIndex(currentSubtitleIndex + 1);
      }, 500);
    }
  };

  // 퀴즈 토큰 클릭 핸들러
  const handleTokenClick = (token: string) => {
    // 퀴즈 관련 함수들은 제거됨
  };

  // 선택된 토큰 제거
  const handleSelectedTokenClick = (index: number) => {
    // 퀴즈 관련 함수들은 제거됨
  };

  // 퀴즈 정답 확인
  const checkQuizAnswer = () => {
    // 퀴즈 관련 함수들은 제거됨
  };

  // 정확도 계산
  const calculateAccuracy = () => {
    const completed = subtitles.filter(s => s.completed).length;
    return completed > 0 ? Math.round((completed / subtitles.length) * 100) : 0;
  };

  // 진행률 계산
  const calculateProgress = () => {
    const completed = subtitles.filter(s => s.completed).length;
    return subtitles.length > 0 ? (completed / subtitles.length) * 100 : 0;
  };

  // 학습 결과 저장 함수
  // 학습 결과 저장 함수 - 임시 비활성화
  /*
  const saveStudyResults = async () => {
    if (!currentUser || subtitles.length === 0) return;
    
    try {
      const completedCount = subtitles.filter(s => s.completed).length;
      const accuracy = calculateAccuracy();
      
      const sessionData = {
        date: new Date().toISOString().split('T')[0], // "2025-01-20"
        gameType: '자막_번역',
        totalScore: completedCount * 10, // 완료된 자막당 10점
        problemCount: subtitles.length,
        studyTime: Math.floor((Date.now() - (window as any).sessionStartTime || Date.now()) / 1000),
        averageScore: completedCount > 0 ? (completedCount * 10) / subtitles.length : 0,
        metadata: {
          difficulty: '중급',
          domain: '자막번역',
          targetLanguage: '중국어',
          completedCount: completedCount,
          accuracy: accuracy,
          totalSubtitles: subtitles.length
        }
      };
      
      await saveStudySession(sessionData);
      console.log('자막 번역 결과 저장 완료:', sessionData);
    } catch (error) {
      console.error('자막 번역 결과 저장 실패:', error);
    }
  };
  */

  const handleShowHint = () => {
    setShowHint(!showHint);
  };

  const handleLoopCurrentSection = () => {
    if (!player || subtitles.length === 0) {
      console.log('구간반복 실패: 플레이어 또는 자막 없음');
      return;
    }
    
    // 이미 반복 중이면 중지
    if (isLooping) {
      stopLooping();
      return;
    }
    
    const currentVideoTime = player.getCurrentTime();
    
    // 현재 실제 영상 시간에 맞는 자막 찾기 (싱크 오프셋 적용 안 함)
    const actualSubtitleIndex = findSubtitleByTimeSimple(currentVideoTime);
    
    console.log('실제 영상 시간 기반 자막 검색:', {
      currentVideoTime: currentVideoTime.toFixed(2) + '초',
      currentSubtitleIndex: currentSubtitleIndex,
      actualSubtitleIndex: actualSubtitleIndex,
      syncedTime: (currentVideoTime + syncOffset).toFixed(2) + '초'
    });
    
    // 실제 영상 시간에 맞는 자막이 없으면 현재 인덱스 사용
    const targetSubtitleIndex = actualSubtitleIndex !== -1 ? actualSubtitleIndex : currentSubtitleIndex;
    
    if (!subtitles[targetSubtitleIndex]) {
      console.log('대상 자막 없음:', targetSubtitleIndex);
      alert('현재 시점에 맞는 자막이 없습니다.');
      return;
    }
    
    const targetSubtitle = subtitles[targetSubtitleIndex];
    const startTime = parseTimeToSeconds(targetSubtitle.start_time);
    const endTime = parseTimeToSeconds(targetSubtitle.end_time);
    
    console.log('구간반복 대상 자막:', {
      index: targetSubtitleIndex,
      line: targetSubtitle.line,
      text_cn: targetSubtitle.text_cn,
      startTimeStr: targetSubtitle.start_time,
      endTimeStr: targetSubtitle.end_time,
      startTime: startTime.toFixed(2) + '초',
      endTime: endTime.toFixed(2) + '초',
      duration: (endTime - startTime).toFixed(2) + '초'
    });
    
    // 시간 유효성 검사
    if (startTime >= endTime || endTime - startTime < 0.5) {
      console.log('구간반복 실패: 잘못된 시간 범위', { startTime, endTime });
      alert('자막 시간 정보가 잘못되었거나 너무 짧습니다.');
      return;
    }
    
    // 현재 영상 시간이 자막 구간 안에 있는지 확인
    const isVideoTimeInRange = currentVideoTime >= startTime && currentVideoTime <= endTime;
    
    console.log('시간 유효성 검사:', {
      currentVideoTime: currentVideoTime.toFixed(2),
      startTime: startTime.toFixed(2),
      endTime: endTime.toFixed(2),
      isVideoTimeInRange: isVideoTimeInRange,
      timeDiffFromStart: (currentVideoTime - startTime).toFixed(2) + '초'
    });
    
    setLoopStartTime(startTime);
    setLoopEndTime(endTime);
    setIsLooping(true);
    
    // 자막 인덱스도 업데이트 (자막 동기화)
    setCurrentSubtitleIndex(targetSubtitleIndex);
    
    console.log('구간반복 시작:', {
      fromTime: currentVideoTime.toFixed(2) + '초',
      toTime: startTime.toFixed(2) + '초 ~ ' + endTime.toFixed(2) + '초'
    });
    
    // 시작 지점으로 이동
    player.seekTo(startTime, true);
    player.playVideo();
    
    // 반복 체크 인터벌 시작
    const interval = setInterval(() => {
      try {
        const currentTime = player.getCurrentTime();
        
        if (currentTime >= endTime) {
          console.log('구간 끝 도달:', {
            currentTime: currentTime.toFixed(2),
            endTime: endTime.toFixed(2),
            backToStart: startTime.toFixed(2)
          });
          player.seekTo(startTime, true);
        }
      } catch (error) {
        console.error('구간반복 체크 오류:', error);
        stopLooping();
      }
    }, 100);
    
    setLoopInterval(interval);
    console.log('=== 구간반복 활성화 완료 ===');
  };

  const stopLooping = () => {
    console.log('구간반복 중지');
    setIsLooping(false);
    setLoopStartTime(0);
    setLoopEndTime(0);
    
    // 반복 인터벌 정리
    if (loopInterval) {
      clearInterval(loopInterval);
      setLoopInterval(null);
      console.log('반복 인터벌 정리 완료');
    }
  };

  // 재생 속도 조절 함수
  const changePlaybackRate = (rate: number) => {
    if (player && player.setPlaybackRate) {
      try {
        player.setPlaybackRate(rate);
        setPlaybackRate(rate);
        console.log(`재생 속도 변경: ${rate}x`);
      } catch (error) {
        console.error('재생 속도 변경 오류:', error);
      }
    }
  };

  // SRT 내보내기 함수 (Firebase 기반)
  const exportToSRT = async () => {
    if (!currentUser) {
      alert('SRT 내보내기를 위해서는 로그인이 필요합니다.');
      return;
    }

    try {
      // Firebase에서 사용자의 저장된 번역 가져오기
      const translationsRef = collection(db, 'userTranslations');
      const q = query(
        translationsRef,
        where('userId', '==', currentUser.uid)
      );
      
      const querySnapshot = await getDocs(q);
      const savedTranslations: any[] = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        savedTranslations.push({
          id: doc.id,
          subtitleId: data.subtitleId || '',
          originalText: data.originalText || '',
          translation: data.translation || '',
          startTime: data.startTime || '',
          endTime: data.endTime || '',
          timestamp: data.timestamp?.toDate?.()?.toISOString() || new Date().toISOString()
        });
      });

      if (savedTranslations.length === 0) {
        alert('저장된 번역이 없습니다.\n\n번역을 작성한 후 "내 번역 저장하기" 버튼을 눌러주세요.');
        return;
      }

      // 시간순으로 정렬 (가장 최근 저장된 것부터)
      savedTranslations.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      // SRT 형식으로 변환
      let srtContent = '';
      savedTranslations.forEach((translation, index) => {
        const sequenceNumber = index + 1;
        
        // 디버깅을 위한 로그
        console.log(`번역 ${index + 1}:`, {
          startTime: translation.startTime,
          endTime: translation.endTime,
          translation: translation.translation
        });
        
        const startTime = formatTimeForSRT(translation.startTime);
        const endTime = formatTimeForSRT(translation.endTime);
        const text = translation.translation;

        srtContent += `${sequenceNumber}\n`;
        srtContent += `${startTime} --> ${endTime}\n`;
        srtContent += `${text}\n\n`;
      });

      // 파일 다운로드
      const blob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `my_translation_${new Date().toISOString().slice(0, 10)}.srt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      alert(`${savedTranslations.length}개의 저장된 번역이 SRT 파일로 내보내졌습니다!`);
    } catch (error) {
      console.error('SRT 내보내기 오류:', error);
      alert('내보내기 중 오류가 발생했습니다.');
    }
  };

  // SRT 시간 형식 변환 함수 (HH:MM:SS,mmm)
  const formatTimeForSRT = (timeString: string): string => {
    if (!timeString) return '00:00:00,000';
    
    // 이미 SRT 형식이면 그대로 반환
    if (timeString.includes(',') && timeString.length >= 12) {
      return timeString;
    }
    
    // 시간 문자열을 초 단위로 변환
    const totalSeconds = parseTimeToSeconds(timeString);
    
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Math.floor(totalSeconds % 60);
    const milliseconds = Math.floor((totalSeconds % 1) * 1000);
    
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')},${milliseconds.toString().padStart(3, '0')}`;
  };

  // 튜토리얼 관련 함수들
  const handleTutorialNext = () => {
    if (currentTutorialStep < tutorialSteps.length - 1) {
      setCurrentTutorialStep(currentTutorialStep + 1);
    } else {
      handleTutorialClose();
    }
  };

  const handleTutorialPrev = () => {
    if (currentTutorialStep > 0) {
      setCurrentTutorialStep(currentTutorialStep - 1);
    }
  };

  const handleTutorialClose = (dontShowAgain?: boolean) => {
    setShowTutorial(false);
    
    // 튜토리얼 완료 시 원래 스크롤 위치로 복원
    window.scrollTo({ top: tutorialStartScrollY, behavior: 'smooth' });
    
    if (dontShowAgain) {
      localStorage.setItem('subtitle-tutorial-completed', 'true');
      setTutorialCompleted(true);
    }
  };

  const startTutorial = () => {
    // 튜토리얼 시작 시 현재 스크롤 위치 저장
    setTutorialStartScrollY(window.scrollY);
    setShowTutorial(true);
    setCurrentTutorialStep(0);
  };

  const getTutorialTargetPosition = () => {
    if (!tutorialTargetElement) return { top: 0, left: 0, width: 0, height: 0 };

    const rect = tutorialTargetElement.getBoundingClientRect();
    const padding = tutorialSteps[currentTutorialStep]?.padding || 8;
    
    return {
      top: rect.top - padding,
      left: rect.left - padding,
      width: rect.width + (padding * 2),
      height: rect.height + (padding * 2),
    };
  };

  const getTutorialTooltipPosition = () => {
    if (!tutorialTargetElement) return { top: 0, left: 0 };

    const rect = tutorialTargetElement.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const tooltipWidth = 320;
    const tooltipHeight = 200;
    const margin = 16;

    let top, left;

    // 오른쪽에 공간이 있으면 오른쪽에 배치
    if (rect.right + tooltipWidth + margin < viewportWidth) {
      left = rect.right + margin;
      top = rect.top;
    }
    // 왼쪽에 공간이 있으면 왼쪽에 배치
    else if (rect.left - tooltipWidth - margin > 0) {
      left = rect.left - tooltipWidth - margin;
      top = rect.top;
    }
    // 위쪽에 공간이 있으면 위쪽에 배치
    else if (rect.top - tooltipHeight - margin > 0) {
      left = rect.left;
      top = rect.top - tooltipHeight - margin;
    }
    // 아래쪽에 배치
    else {
      left = rect.left;
      top = rect.bottom + margin;
    }

    // 화면 경계를 벗어나지 않도록 조정
    if (left + tooltipWidth > viewportWidth) {
      left = viewportWidth - tooltipWidth - margin;
    }
    if (left < margin) {
      left = margin;
    }
    if (top + tooltipHeight > viewportHeight) {
      top = viewportHeight - tooltipHeight - margin;
    }
    if (top < margin) {
      top = margin;
    }

    return { top, left };
  };

  // AI 번역 평가 함수
  const evaluateTranslation = async () => {
    if (!userTranslation.trim()) {
      alert('번역을 먼저 입력해주세요.');
      return;
    }

    setIsEvaluating(true);
    setAiEvaluation(null);

    try {
      const prompt = `당신은 중국어-한국어 자막 번역 전문가입니다.아래 기준에 따라서 평가해주시고, 존댓말을 사용하세요.

【평가 대상】
• 중국어 원문: ${currentSubtitle?.text_cn || ''}
• 정답 번역: ${currentSubtitle?.text_kr || ''}
• 사용자 번역: ${userTranslation}

【평가 기준】
1. 정확성: 원문의 의미가 정확히 전달되었습니까?
2. 자연스러움: 한국어로 자연스럽게 읽히는가?
3. 자막으로서의 적합성: 자막의 특성(길이, 읽기 속도 등)에 적합한가?

【답변 형식】
다음 형식으로만 답변하세요:

📊 번역 품질 평가
• 정확성: [점수/5]점 ⭐⭐⭐⭐⭐ - [간단한 설명]
• 자연스러움: [점수/5]점 ⭐⭐⭐⭐⭐ - [간단한 설명]  
• 자막 적합성: [점수/5]점 ⭐⭐⭐⭐⭐ - [간단한 설명]

💡 개선 제안
[구체적인 개선 방향 1-2개 제시]`;

      // 폴백 모델 우선순위 배열
      const MODELS = [
        { type: 'gemini', name: 'gemini-2.5-flash-lite', priority: 1 },
        { type: 'gemini', name: 'gemini-1.5-flash', priority: 2 },
        { type: 'gemini', name: 'gemini-2.0-flash', priority: 3 },
        { type: 'gpt', name: 'gpt-4o-mini', priority: 4 },
        { type: 'gpt', name: 'gpt-3.5-turbo-0125', priority: 5 },
        { type: 'gpt', name: 'gpt-4.1-mini', priority: 6 }
      ];

      let lastError: any = null;
      let evaluation = '';

      // 각 모델을 순서대로 시도
      for (const model of MODELS) {
        try {
          if (model.type === 'gemini') {
            // Gemini API 호출
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model.name}:generateContent?key=${import.meta.env.VITE_GEMINI_API_KEY}`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                contents: [{
                  parts: [{
                    text: prompt
                  }]
                }]
              })
            });

            if (!response.ok) {
              throw new Error(`${model.name} API 호출 실패: ${response.status}`);
            }

            const data = await response.json();
            evaluation = data.candidates?.[0]?.content?.parts?.[0]?.text || '평가를 받아오지 못했습니다.';
            
          } else if (model.type === 'gpt') {
            // GPT API 호출
            const response = await fetch('https://api.openai.com/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${import.meta.env.VITE_OPENAI_API_KEY}`
              },
              body: JSON.stringify({
                model: model.name,
                messages: [
                  {
                    role: 'system',
                    content: '당신은 중국어-한국어 자막 번역 전문가입니다. 번역 품질을 평가하고 개선 제안을 해주세요.'
                  },
                  {
                    role: 'user',
                    content: prompt
                  }
                ],
                max_tokens: 1000,
                temperature: 0.3
              })
            });

            if (!response.ok) {
              throw new Error(`${model.name} API 호출 실패: ${response.status}`);
            }

            const data = await response.json();
            evaluation = data.choices?.[0]?.message?.content || '평가를 받아오지 못했습니다.';
          }
          
          // 성공하면 루프 종료
          console.log(`${model.name} (${model.type}) 모델로 평가 완료`);
          break;
          
        } catch (error: any) {
          console.warn(`${model.name} (${model.type}) 모델 호출 실패:`, error.message);
          lastError = error;
          // 다음 모델로 계속 시도
          continue;
        }
      }

      if (!evaluation) {
        throw new Error(`모든 AI 모델 호출에 실패했습니다. 마지막 오류: ${lastError?.message || '알 수 없는 오류'}`);
      }
      
      // 디버깅을 위해 AI 응답 출력
      console.log('AI 평가 응답:', evaluation);
      
      setAiEvaluation(evaluation);
    } catch (error) {
      console.error('AI 평가 오류:', error);
      setAiEvaluation('AI 평가 중 오류가 발생했습니다.');
    } finally {
      setIsEvaluating(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-[#1a1a1a] text-white">
        <div className="text-2xl">자막 데이터를 불러오는 중...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-[#1a1a1a] text-white">
        <div className="text-2xl text-red-400">{error}</div>
      </div>
    );
  }

  const currentSubtitle = subtitles[currentSubtitleIndex];
  const completedCount = subtitles.filter(s => s.completed).length;
  const quizCount = subtitles.filter(s => s.vocabulary && s.vocabulary.some(v => v.quiz)).length;

  return (
    <div 
      className="w-full h-screen flex bg-[#1a1a1a] text-white overflow-hidden test-tailwind" 
      style={{ 
        fontFamily: 'Segoe UI, Tahoma, Geneva, Verdana, sans-serif', 
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        maxWidth: 'none',
        zIndex: 1000
      }}
    >
      {/* 왼쪽: 비디오 + 타임라인 - 더 넓게 */}
      <div className="h-screen flex flex-col" style={{ flex: '3' }}>
        {/* 비디오 영역 */}
        <div className="flex-1 relative bg-black min-h-0">
          {/* YouTube 플레이어 컨테이너 */}
          <div 
            id="youtube-player" 
            className="w-full h-full absolute inset-0"
          ></div>
          
          {/* 로딩 메시지 (플레이어가 준비되지 않은 경우) */}
          {!player && (
            <div className="absolute inset-0 flex items-center justify-center bg-black">
              <div className="text-center">
                <span className="text-white text-xl block mb-2">🎬 YouTube 비디오 영역</span>
                <small className="text-gray-400">실제 구현시 YouTube iframe 또는 video 태그</small>
              </div>
            </div>
          )}
          
          {/* 자막 오버레이 - displaySubtitleIndex를 사용 */}
          {displaySubtitleIndex !== null && subtitles[displaySubtitleIndex] && (
            <div className="absolute bottom-12 left-1/2 -translate-x-1/2 bg-black/80 text-white px-5 py-2.5 rounded text-2xl max-w-[80%] text-center shadow-2xl z-10">
              {/* 중국어 자막만 표시 */}
              <div className="mb-2">
                <span dangerouslySetInnerHTML={{ __html: subtitles[displaySubtitleIndex].text_cn }} />
              </div>
              {/* 사용자 입력 번역이 있으면 실시간으로 표시 (현재 편집 중인 자막에만 표시) */}
              {displaySubtitleIndex === currentSubtitleIndex && liveTranslation && (
                <div className="text-yellow-300 text-xl">
                  {liveTranslation}
                </div>
              )}
            </div>
          )}
        </div>
        
        {/* 타임라인 */}
        <div className="h-[200px] bg-[#2a2a2a] border-t border-[#444] flex flex-col shrink-0">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-[#333] text-sm">
            <button className="bg-[#555] hover:bg-[#666] rounded px-4 py-2 text-white border-none cursor-pointer" onClick={goToPrevious}>⏮</button>
            <button 
              className={`rounded px-4 py-2 text-white border-none cursor-pointer ${isPlaying ? 'bg-[#007acc]' : 'bg-[#555] hover:bg-[#666]'}`}
              onClick={togglePlayPause}
            >
              {isPlaying ? '⏸' : '▶'}
            </button>
            <button className="bg-[#555] hover:bg-[#666] rounded px-4 py-2 text-white border-none cursor-pointer" onClick={goToNext}>⏭</button>
            <div className="flex gap-2 ml-auto">
              <button 
                className="bg-[#555] hover:bg-[#666] rounded px-3 py-1 text-white border-none cursor-pointer text-xs"
                onClick={() => setSyncOffset(prev => prev - 0.5)}
              >
                싱크 -0.5초
              </button>
              <button 
                className="bg-[#555] hover:bg-[#666] rounded px-3 py-1 text-white border-none cursor-pointer text-xs"
                onClick={() => setSyncOffset(prev => prev + 0.5)}
              >
                싱크 +0.5초
              </button>
            </div>
          </div>
          <div className="flex-1 relative bg-[#1e1e1e] overflow-x-auto p-2.5">
            <div className="h-15 relative mb-2.5">
              {/* 재생 속도 조절 버튼들 - 가운데 정렬 */}
              <div className="flex justify-center items-center h-full">
                <div className="flex items-center gap-2 bg-[#333] rounded-lg px-3 py-2">
                  <span className="text-gray-300 text-xs mr-2">속도:</span>
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                    <button
                      key={rate}
                      onClick={() => changePlaybackRate(rate)}
                      className={`px-2 py-1 rounded text-xs transition-colors ${
                        playbackRate === rate 
                          ? 'bg-[#007acc] text-white' 
                          : 'bg-[#555] text-gray-300 hover:bg-[#666]'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {/* 오른쪽: 편집 패널 - 전체 넓이 */}
      <div className="h-screen bg-[#2a2a2a] border-l border-[#444] flex flex-col" style={{ flex: '2' }}>
                {/* 헤더 */}
        <div className="flex items-center justify-between px-4 py-3.5 bg-[#333] border-b border-[#444] shrink-0">
          <h3 className="text-lg font-bold">자막 편집</h3>
          <div className="flex items-center gap-2">
            {currentUser ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowProfileModal(true)}
                  className="w-8 h-8 bg-blue-500 rounded-full flex items-center justify-center text-white font-bold text-sm hover:bg-blue-600 transition-colors"
                  title={currentUser.email || ''}
                >
                  {currentUser.email?.charAt(0).toUpperCase() || 'U'}
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowLoginModal(true)}
                className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 transition-colors"
              >
                로그인
              </button>
            )}
          </div>
        </div>
        
        {/* 콘텐츠 영역 */}
        <div className="flex-1 p-5 overflow-y-auto text-sm min-h-0 subtitle-panel" style={{ fontSize: '17px', textAlign: 'center' }}>
          {currentSubtitle ? (
            <>
              {/* 진행률 바 */}
              <div className="bg-[#333] h-1 rounded-sm mb-5">
                <div 
                  className="bg-gradient-to-r from-[#007acc] to-[#9c27b0] h-full rounded-sm transition-all duration-300"
                  style={{ width: `${calculateProgress()}%` }}
                ></div>
              </div>

              {/* 원문 영역 */}
              <div className="mb-5 subtitle-content-area">
                <label className="block mb-1 font-bold" style={{ fontSize: '17px', textAlign: 'center' }}>원문 (중국어)</label>
                <div className="bg-[#1e1e1e] p-3.5 rounded mb-2.5 border-l-4 border-[#007acc]" style={{ fontSize: '19px', textAlign: 'center' }}>
                  <div className="text-base" dangerouslySetInnerHTML={{ __html: currentSubtitle.text_cn }}></div>
                </div>

                <div className="flex items-center justify-center mb-1" style={{ fontSize: '17px' }}>
                  <label className="font-bold" style={{ fontSize: '17px', textAlign: 'center' }}>번역 (한국어)</label>
                  <button 
                    className="text-xs bg-[#555] hover:bg-[#666] px-2 py-1 rounded text-white ml-2"
                    style={{ fontSize: '15px' }}
                    onClick={() => setShowKoreanAnswer(!showKoreanAnswer)}
                  >
                    {showKoreanAnswer ? '숨기기' : '보기'}
                  </button>
                </div>
                <div className="bg-[#1e1e1e] p-3.5 rounded mb-2.5 border-l-4 border-[#28a745]" style={{ fontSize: '19px', textAlign: 'center' }}>
                  {showKoreanAnswer ? (
                    <div className="text-base" dangerouslySetInnerHTML={{ __html: currentSubtitle.text_kr }}></div>
                  ) : (
                    <div className="text-gray-400 text-sm" style={{ fontSize: '15px', textAlign: 'center' }}>번역 참고문을 보려면 '보기' 버튼을 누르세요</div>
                  )}
                </div>

                <div className="translation-input-area">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold" style={{ fontSize: '17px', textAlign: 'center' }}>내 번역</label>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded font-bold ${
                          characterCount <= 30
                            ? 'bg-green-600 text-white'
                            : characterCount <= 45
                            ? 'bg-yellow-500 text-white'
                            : 'bg-red-600 text-white'
                        }`}
                        style={{ fontSize: '18px', minWidth: '60px', textAlign: 'center', display: 'inline-block' }}
                      >
                        {characterCount}자
                      </span>
                      <button
                        onClick={evaluateTranslation}
                        disabled={!userTranslation.trim() || isEvaluating}
                        className={`px-3 py-1 rounded font-bold transition-colors ${
                          isEvaluating
                            ? 'bg-gray-500 text-gray-300 cursor-not-allowed'
                            : userTranslation.trim()
                            ? 'bg-blue-600 text-white hover:bg-blue-700'
                            : 'bg-gray-500 text-gray-300 cursor-not-allowed'
                        }`}
                        style={{ fontSize: '18px', minWidth: '60px', textAlign: 'center', display: 'inline-block' }}
                      >
                        {isEvaluating ? '평가중...' : 'AI평가받기'}
                      </button>
                    </div>
                  </div>
                  <textarea
                    className="w-full min-h-[80px] bg-[#333] text-white border border-[#555] rounded p-3.5 text-sm resize-y focus:border-[#007acc] focus:outline-none"
                    style={{ fontSize: '17px', textAlign: 'center' }}
                    placeholder="여기에 번역을 입력하면, 왼쪽 화면에 번역이 실시간 반영됩니다! 글자수를 고려하여 번역해보세요!"
                    value={userTranslation}
                    onChange={(e) => {
                      setUserTranslation(e.target.value);
                      setLiveTranslation(e.target.value);
                      setCharacterCount(e.target.value.length);
                    }}
                  />
                </div>
                <div className="mt-2 text-gray-400" style={{ fontSize: '15px', textAlign: 'center' }}>
                  권장: 30자 이하
                </div>

                       {/* AI 평가 결과 표시 */}
       {aiEvaluation && (
         <div className="mt-4 p-5 rounded-2xl border border-[#4a90e2]/30 backdrop-blur-md transition-all duration-300 hover:shadow-lg"
              style={{
                background: 'linear-gradient(135deg, rgba(74, 144, 226, 0.15) 0%, rgba(80, 200, 120, 0.15) 100%)'
              }}>
           {/* 헤더 */}
           <div className="flex items-center mb-4 pb-3 border-b border-white/10">
             <div className="w-7 h-7 rounded-full flex items-center justify-center mr-3 text-sm shadow-lg"
                  style={{
                    background: 'linear-gradient(135deg, #4a90e2, #50c878)',
                    boxShadow: '0 2px 8px rgba(74, 144, 226, 0.3)'
                  }}>
               🤖
             </div>
             <div className="text-[#4a90e2] font-bold text-base" style={{textShadow: '0 1px 2px rgba(0, 0, 0, 0.1)'}}>
               AI 번역 평가
             </div>
           </div>

           {/* 평가 내용 파싱 및 표시 */}
           <div className="space-y-4">
             {(() => {
               const lines = aiEvaluation.split('\n');
               const ratings: {category: string, score: number, description: string}[] = [];
               let tips: string[] = [];
               let currentSection = '';

                                for (const line of lines) {
                   if (line.includes('📊 번역 품질 평가')) {
                     currentSection = 'ratings';
                   } else if (line.includes('💡 개선 제안')) {
                     currentSection = 'tips';
                   } else if (line.includes('•') && line.includes('점')) {
                     // 평가 항목 파싱 - 대괄호 형식도 처리
                     const match = line.match(/•\s*([^:]+):\s*\[(\d+)\/5\]점\s*[⭐☆★☆]*\s*-\s*(.+)/);
                     if (match) {
                       ratings.push({
                         category: match[1].trim(),
                         score: parseInt(match[2]),
                         description: match[3].trim()
                       });
                     } else {
                       // 대괄호 없는 형식도 처리
                       const simpleMatch = line.match(/•\s*([^:]+):\s*(\d+)\/5점\s*[⭐☆★☆]*\s*-\s*(.+)/);
                       if (simpleMatch) {
                         ratings.push({
                           category: simpleMatch[1].trim(),
                           score: parseInt(simpleMatch[2]),
                           description: simpleMatch[3].trim()
                         });
                       }
                     }
                   } else if (currentSection === 'tips' && line.trim() && !line.includes('•')) {
                     tips.push(line.trim());
                   }
                 }

               return (
                 <>
                   {/* 별점 평가 카드들 */}
                   <div className="grid gap-3 mb-5">
                     {ratings.map((rating, index) => (
                       <div key={index} 
                            className="bg-white/8 rounded-xl p-4 border border-white/15 transition-all duration-300 hover:bg-white/12 hover:-translate-y-0.5 hover:shadow-lg">
                         <div className="flex items-center justify-between mb-2">
                           <div className="text-[#e0e0ff] font-semibold text-sm">{rating.category}</div>
                           <div className="text-[#b0b0d0] text-xs bg-white/10 px-2 py-1 rounded-full">
                             {rating.score}/5점
                           </div>
                         </div>
                         <div className="flex gap-1 mb-3">
                           {[1, 2, 3, 4, 5].map((star) => (
                             <span key={star} 
                                   className={`text-lg transition-transform duration-200 hover:scale-110 ${
                                     star <= rating.score ? 'text-[#ffd700]' : 'text-[#444]'
                                   }`}
                                   style={{filter: 'drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3))'}}>
                               {star <= rating.score ? '★' : '☆'}
                             </span>
                           ))}
                         </div>
                         <div className="text-[#e0e0ff] text-sm leading-relaxed">{rating.description}</div>
                       </div>
                     ))}
                   </div>

                   {/* 개선 제안 섹션 */}
                   {tips.length > 0 && (
                     <div className="rounded-xl p-4 relative overflow-hidden"
                          style={{
                            background: 'linear-gradient(135deg, rgba(255, 193, 7, 0.15) 0%, rgba(255, 152, 0, 0.15) 100%)',
                            border: '1px solid rgba(255, 193, 7, 0.3)'
                          }}>
                       <div className="absolute inset-0 bg-gradient-to-br from-transparent via-[rgba(255,193,7,0.02)] to-transparent pointer-events-none"></div>
                       <div className="relative z-10">
                         <div className="flex items-center mb-3">
                           <span className="text-base mr-2 animate-pulse">💡</span>
                           <div className="text-[#ffc107] font-bold text-sm">개선 제안</div>
                         </div>
                         <div className="text-[#f0f0ff] text-sm leading-relaxed">
                           <ol className="list-decimal list-inside space-y-2">
                             {tips.map((tip, index) => (
                               <li key={index} className="pl-2">{tip}</li>
                             ))}
                           </ol>
                         </div>
                       </div>
                     </div>
                   )}
                 </>
               );
             })()}
           </div>
         </div>
       )}
              </div>

              {/* 힌트 섹션 */}
              {showHint && (
                <div className="bg-[#2a2a1a] border-l-4 border-[#ffc107] p-3.5 mt-2.5 rounded-r">
                  <div className="flex items-center mb-2">
                    <span className="text-[#ffc107] mr-2">💡</span>
                    <strong className="text-[#ffc107]">번역 힌트</strong>
                  </div>
                  
                  {currentSubtitle.vocabulary && currentSubtitle.vocabulary.length > 0 ? (
                    <div className="space-y-3">
                      {currentSubtitle.vocabulary.map((vocab, index) => (
                        <div key={index} className="bg-[#333] p-3 rounded">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-bold text-[#ffff00] text-base">{vocab.word}</span>
                            <span className="text-[#aaa] text-sm">({vocab.pinyin})</span>
                            <span className="text-[#28a745] text-sm">{vocab.meaning}</span>
                          </div>
                          <div className="text-[#ccc] text-sm">
                            예시: {vocab.example}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[#ccc] text-sm">
                      해당 라인에는 힌트가 없습니다. 도움이 필요하면 오른쪽의 챗봇에게 물어보세요
                    </div>
                  )}
                </div>
              )}

              {/* 액션 버튼들 */}
              <div className="space-y-3 mt-4">
                {/* 첫 번째 줄: 내비게이션 및 기본 기능 */}
                <div className="flex justify-center space-x-3">
                  <button
                    onClick={goToPrevious}
                    disabled={currentSubtitleIndex === 0}
                    className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-500 disabled:cursor-not-allowed"
                  >
                    이전 자막
                  </button>
                  <button
                    onClick={goToNext}
                    disabled={currentSubtitleIndex === subtitles.length - 1}
                    className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-500 disabled:cursor-not-allowed"
                  >
                    다음 자막
                  </button>
                  <button
                    onClick={handleLoopCurrentSection}
                    className={`px-4 py-2 rounded ${
                      isLooping 
                        ? 'bg-red-600 text-white hover:bg-red-700' 
                        : 'bg-gray-600 text-white hover:bg-gray-700'
                    }`}
                  >
                    {isLooping ? '반복중지' : '구간반복'}
                  </button>
                  <button
                    onClick={handleShowHint}
                    className="px-4 py-2 bg-purple-600 text-white rounded hover:bg-purple-700"
                  >
                    힌트
                  </button>
                </div>

                {/* 두 번째 줄: 저장 및 내보내기 기능 */}
                <div className="flex justify-center space-x-3">
                  <button
                    onClick={handleSubmitTranslation}
                    disabled={!userTranslation.trim() || !currentUser}
                    className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 disabled:bg-gray-500 disabled:cursor-not-allowed font-bold"
                    title={!currentUser ? '로그인이 필요합니다' : ''}
                  >
                    내 번역 저장하기
                  </button>
                  <button
                    onClick={exportToSRT}
                    className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700 font-bold"
                    title="저장한 내 번역을 SRT파일로 다운로드합니다"
                  >
                    SRT 내보내기
                  </button>
                  <button
                    onClick={() => setShowShortcuts(!showShortcuts)}
                    className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700"
                    title="단축키 도움말 (?)"
                  >
                    단축키
                  </button>
                </div>
              </div>

              {/* 번역 가이드 - 편집 패널 하단에 추가 */}
              <div className="mt-6 p-4 subtitle-guide">
                <div className="flex items-center mb-3">
                  <span className="text-2xl mr-2">💡</span>
                  <h4 className="text-white font-bold text-lg">자막 번역, 이것만 기억하세요!</h4>
                </div>
                <div className="space-y-2 text-base leading-relaxed">
                  <div className="flex items-start">
                    <span className="mr-1.5 mt-0.5 text-base">📝</span>
                    <span className="text-gray-300"><strong>길이 제한:</strong> 한 화면에 짧게, 보통 한 줄에 12~15자, 최대 2줄 유지!</span>
                  </div>
                  <div className="flex items-start">
                    <span className="mr-1.5 mt-0.5 text-base">⏱️</span>
                    <span className="text-gray-300"><strong>읽기 속도:</strong> 영상 대사보다 빠르게 읽히게!</span>
                  </div>
                  <div className="flex items-start">
                    <span className="mr-1.5 mt-0.5 text-base">🗣️</span>
                    <span className="text-gray-300"><strong>구어체 사용:</strong> 영상처럼 자연스러운 대화체로!</span>
                  </div>
                  <div className="flex items-start">
                    <span className="mr-1.5 mt-0.5 text-base">✨</span>
                    <span className="text-gray-300"><strong>핵심 전달:</strong> 불필요한 말은 과감히 생략!</span>
                  </div>
                  <div className="flex items-start">
                    <span className="mr-1.5 mt-0.5 text-base">⏰</span>
                    <span className="text-gray-300"><strong>정확한 싱크:</strong> 대사 시작/끝에 칼같이 맞춰!</span>
                  </div>
                  <div className="flex items-start">
                    <span className="mr-1.5 mt-0.5 text-base">✅</span>
                    <span className="text-gray-300"><strong>한국어 규칙:</strong> 띄어쓰기, 맞춤법은 기본!</span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-[#1e1e1e] p-2.5 rounded mb-5 font-mono text-sm">
              자막을 선택하세요
            </div>
          )}
        </div>
        
        {/* 상태바 */}
        <div className="bg-[#333] px-3.5 py-2 text-xs text-[#aaa] border-t border-[#444] shrink-0">
          진행률: {completedCount}/{subtitles.length} 자막 완료 | 퀴즈: {quizCount}개 | 정확도: {calculateAccuracy()}%
        </div>
      </div>

      {/* 단축키 도움말 모달 */}
      {showShortcuts && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-[#2a2a2a] text-white p-6 rounded-lg max-w-md w-full mx-4 border border-[#444]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold flex items-center">
                <span className="mr-2">⌨️</span>
                키보드 단축키
              </h3>
              <button
                onClick={() => setShowShortcuts(false)}
                className="text-gray-400 hover:text-white text-xl"
              >
                ×
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="font-mono bg-[#444] px-2 py-1 rounded text-xs">스페이스</span>
                <span>재생/일시정지</span>
              </div>
              <div className="flex justify-between">
                <span className="font-mono bg-[#444] px-2 py-1 rounded text-xs">← →</span>
                <span>이전/다음 자막</span>
              </div>
              <div className="flex justify-between">
                <span className="font-mono bg-[#444] px-2 py-1 rounded text-xs">R</span>
                <span>구간반복 토글</span>
              </div>
              <div className="flex justify-between">
                <span className="font-mono bg-[#444] px-2 py-1 rounded text-xs">H</span>
                <span>힌트 표시/숨기기</span>
              </div>
              <div className="flex justify-between">
                <span className="font-mono bg-[#444] px-2 py-1 rounded text-xs">K</span>
                <span>한국어 정답 토글</span>
              </div>
              <div className="flex justify-between">
                <span className="font-mono bg-[#444] px-2 py-1 rounded text-xs">F</span>
                <span>번역창 포커스</span>
              </div>
              <div className="flex justify-between">
                <span className="font-mono bg-[#444] px-2 py-1 rounded text-xs">Ctrl+Enter</span>
                <span>번역 제출</span>
              </div>
              <div className="flex justify-between">
                <span className="font-mono bg-[#444] px-2 py-1 rounded text-xs">Esc</span>
                <span>포커스 해제</span>
              </div>
              <div className="flex justify-between">
                <span className="font-mono bg-[#444] px-2 py-1 rounded text-xs">?</span>
                <span>단축키 도웄말</span>
              </div>
            </div>
            <div className="mt-4 text-xs text-gray-400 text-center">
              팁: 번역 입력 중에는 단축키가 비활성화됩니다.
            </div>
          </div>
        </div>
      )}

      {/* 챗봇 위젯 - 임시 비활성화 */}
      {/* <ChatbotWidget initialContext={`현재 자막: ${currentSubtitle?.text_cn || ''}\n번역: ${currentSubtitle?.text_kr || ''}\n내 번역: ${userTranslation || ''}`} /> */}

      {/* 로그인 모달 */}
      <LoginModal 
        isOpen={showLoginModal} 
        onClose={() => setShowLoginModal(false)} 
      />

      {/* 프로필 모달 */}
      <ProfileModal 
        ref={profileModalRef}
        isOpen={showProfileModal} 
        onClose={() => setShowProfileModal(false)} 
      />

      {/* 튜토리얼 오버레이 */}
      {showTutorial && (
        <div className="fixed inset-0 z-[9999]">
          {/* 어두운 배경 */}
          <div 
            ref={tutorialOverlayRef}
            className="absolute inset-0"
            onClick={() => handleTutorialClose()}
          >
            {(() => {
              const targetPosition = getTutorialTargetPosition();
              return (
                <>
                  {/* 위쪽 사각형 */}
                  <div 
                    className="absolute bg-black bg-opacity-50"
                    style={{
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: targetPosition.top,
                    }}
                  />
                  {/* 아래쪽 사각형 */}
                  <div 
                    className="absolute bg-black bg-opacity-50"
                    style={{
                      top: targetPosition.top + targetPosition.height,
                      left: 0,
                      width: '100%',
                      height: window.innerHeight - (targetPosition.top + targetPosition.height),
                    }}
                  />
                  {/* 왼쪽 사각형 */}
                  <div 
                    className="absolute bg-black bg-opacity-50"
                    style={{
                      top: targetPosition.top,
                      left: 0,
                      width: targetPosition.left,
                      height: targetPosition.height,
                    }}
                  />
                  {/* 오른쪽 사각형 */}
                  <div 
                    className="absolute bg-black bg-opacity-50"
                    style={{
                      top: targetPosition.top,
                      left: targetPosition.left + targetPosition.width,
                      width: window.innerWidth - (targetPosition.left + targetPosition.width),
                      height: targetPosition.height,
                    }}
                  />
                </>
              );
            })()}
          </div>
          
          {/* 타겟 하이라이트 */}
          {(() => {
            const targetPosition = getTutorialTargetPosition();
            return (
              <div
                className="absolute border-4 border-sky-400 bg-sky-400 bg-opacity-20 rounded-lg shadow-2xl"
                style={{
                  top: targetPosition.top,
                  left: targetPosition.left,
                  width: targetPosition.width,
                  height: targetPosition.height,
                  boxShadow: '0 0 0 8px rgba(56, 189, 248, 0.3), 0 0 20px rgba(56, 189, 248, 0.5), 0 8px 25px rgba(0, 0, 0, 0.3)',
                  zIndex: 56,
                }}
              />
            );
          })()}

          {/* 툴팁 */}
          {(() => {
            const tooltipPosition = getTutorialTooltipPosition();
            const currentStepData = tutorialSteps[currentTutorialStep];
            
            return (
              <div
                className="absolute bg-white rounded-lg shadow-xl p-6 max-w-sm border border-gray-200"
                style={{
                  top: tooltipPosition.top,
                  left: tooltipPosition.left,
                  zIndex: 60,
                }}
              >
                {/* 진행 표시 */}
                <div className="flex items-center justify-between mb-4">
                  <div className="text-sm text-gray-500">
                    {currentTutorialStep + 1} / {tutorialSteps.length}
                  </div>
                  <button
                    onClick={() => handleTutorialClose()}
                    className="text-gray-400 hover:text-gray-600 text-lg"
                  >
                    ✕
                  </button>
                </div>

                {/* 제목 */}
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {currentStepData?.title}
                </h3>

                {/* 설명 */}
                <p className="text-gray-600 mb-6">
                  {currentStepData?.description}
                </p>

                {/* 버튼들 */}
                <div className="flex items-center justify-between">
                  <div className="flex space-x-2">
                    {currentTutorialStep > 0 && (
                      <button
                        onClick={handleTutorialPrev}
                        className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200 transition-colors"
                      >
                        이전
                      </button>
                    )}
                    <button
                      onClick={handleTutorialNext}
                      className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors"
                    >
                      {currentTutorialStep === tutorialSteps.length - 1 ? '완료' : '다음'}
                    </button>
                  </div>
                  
                  <button
                    onClick={() => handleTutorialClose(true)}
                    className="text-sm text-gray-500 hover:text-gray-700 underline"
                  >
                    다시 보지 않기
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};

export default SubtitleTranslation;