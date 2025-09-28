import React from 'react';
import { useNavigate } from 'react-router-dom';

// 포스터/프로필 이미지 URL은 아래 상수만 바꿔주면 됩니다!
const POSTER_URL = "https://i.namu.wiki/i/oWAcVStR3R3QHQT047aHlE1rJUe5ejq8ZjO4If7Wtz6A-mH38HtqlaVkj-DlXzaz7T8O1vCn645teJQ6SLc6OA.webp";
const CHARACTER_IMAGES = {
  jingchu: "https://an2-img.amz.wtchn.net/image/v2/D-8HDDP8dtceT3P-uDG0rA.jpg?jwt=ZXlKaGJHY2lPaUpJVXpJMU5pSjkuZXlKdmNIUnpJanBiSW1KbklsMHNJbkFpT2lJdmRqSXZjM1J2Y21VdmFXMWhaMlV2TVRZM01EUTRPRE00TkRZek9UTTVORFEwTUNKOS5wVFU4ZnN0SWlyVERuLUFUREllVUZxUW1HNkJtU0FSdmtiekpfd2RSMGlZ",
  laosan: "https://watching-img.pickle.plus/person/ad7aa7a2-2616-4a16-b0f8-1ff3591a35cb-1707484449349.jpg?w=256&q=75&format=webp",
  mother: "https://pic.rmb.bdstatic.com/bjh/240611/9bca11d03d5c42fad76e81fcb9ab66948530.jpeg",
  teacher: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&h=150&fit=crop&crop=face",
};

const SubtitleIntro: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #ffe0ec 0%, #ffd6e0 100%)', color: '#a14c6c', fontFamily: `'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif` }}>
      <style>{`
        .container { max-width: 1200px; margin: 0 auto; padding: 20px; }
        .header { text-align: center; color: #d72660; margin-bottom: 40px; padding: 40px 0; }
        .header h1 { font-size: 3rem; margin-bottom: 10px; text-shadow: 2px 2px 8px #ffd6e0; letter-spacing: 2px; }
        .header .subtitle { font-size: 1.2rem; opacity: 0.9; margin-bottom: 20px; color: #a14c6c; }
        .main-content { display: grid; grid-template-columns: 1fr 2fr; gap: 40px; background: #fff0f6; border: 1px solid #ffd6e0; border-radius: 20px; padding: 40px; box-shadow: 0 20px 60px rgba(255,192,203,0.15); margin-bottom: 30px; }
        .movie-poster { position: relative; }
        .poster-image { width: 100%; border-radius: 15px; box-shadow: 0 10px 30px rgba(255,192,203,0.25); transition: transform 0.3s ease; border: 3px solid #ffd6e0; }
        .poster-image:hover { transform: scale(1.05); }
        .movie-info h2 { color: #d72660; font-size: 2rem; margin-bottom: 20px; border-bottom: 3px solid #ffb6c1; padding-bottom: 10px; display: flex; align-items: center; gap: 10px; }
        .info-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin-bottom: 30px; }
        .info-item { background: #ffe0ec; padding: 15px; border-radius: 10px; border-left: 4px solid #ffb6c1; border: 1px solid #ffd6e0; }
        .info-label { font-weight: bold; color: #d72660; margin-bottom: 5px; }
        .info-value { color: #a14c6c; }
        .synopsis { background: #fff0f6; border: 1px solid #ffd6e0; border-radius: 20px; padding: 40px; box-shadow: 0 20px 60px rgba(255,192,203,0.12); margin-bottom: 30px; }
        .synopsis h3 { color: #d72660; font-size: 1.8rem; margin-bottom: 20px; text-align: center; }
        .synopsis p { font-size: 1.1rem; line-height: 1.8; text-align: justify; color: #a14c6c; }
        .characters { background: #fff0f6; border: 1px solid #ffd6e0; border-radius: 20px; padding: 40px; box-shadow: 0 20px 60px rgba(255,192,203,0.12); margin-bottom: 30px; }
        .characters h3 { color: #d72660; font-size: 1.8rem; margin-bottom: 30px; text-align: center; }
        .character-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 25px; }
        .character-card { background: linear-gradient(135deg, #ffe0ec 0%, #ffd6e0 100%); padding: 25px; border-radius: 15px; text-align: center; transition: transform 0.3s, box-shadow 0.3s; border: 2px solid #ffd6e0; box-shadow: 0 5px 20px rgba(255,192,203,0.10); }
        .character-card:hover { transform: translateY(-5px); box-shadow: 0 15px 35px rgba(255,182,193,0.25); border-color: #ffb6c1; }
        .character-avatar { width: 80px; height: 80px; border-radius: 50%; margin: 0 auto 15px; border: 3px solid #ffb6c1; overflow: hidden; box-shadow: 0 5px 15px rgba(255,182,193,0.18); }
        .character-avatar img { width: 100%; height: 100%; object-fit: cover; }
        .character-name { font-size: 1.3rem; font-weight: bold; color: #d72660; margin-bottom: 10px; }
        .actor-name { font-size: 1rem; color: #a14c6c; margin-bottom: 15px; }
        .character-desc { font-size: 0.95rem; line-height: 1.6; color: #a14c6c; }
        .cta-section { text-align: center; padding: 60px 20px; }
        .cta-button { display: inline-block; background: linear-gradient(135deg, #ffb6c1 0%, #ff69b4 100%); color: white; text-decoration: none; padding: 20px 50px; border-radius: 50px; font-size: 1.3rem; font-weight: bold; transition: all 0.3s; box-shadow: 0 10px 30px rgba(255,182,193,0.25); text-transform: uppercase; letter-spacing: 1px; }
        .cta-button:hover { transform: translateY(-3px); box-shadow: 0 20px 40px rgba(255,182,193,0.35); background: linear-gradient(135deg, #ff69b4 0%, #d72660 100%); }
        .highlight { background: linear-gradient(120deg, #ffb6c1 0%, #ff69b4 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text; font-weight: bold; }
        @media (max-width: 768px) { .main-content { grid-template-columns: 1fr; padding: 20px; } .header h1 { font-size: 2rem; } .info-grid { grid-template-columns: 1fr; } .character-grid { grid-template-columns: 1fr; } }
      `}</style>
      <div className="container">
        {/* 헤더 */}
        <div className="header">
          <h1>4.3.3 AI 자막 번역 연습 시스템</h1>
          <div className="subtitle">산사나무 아래</div>
          <div className="subtitle">山楂樹之戀 | Under the Hawthorn Tree</div>
          <div className="subtitle">장이모우 감독의 순수 로맨스 걸작</div>
        </div>
        {/* 메인 콘텐츠 */}
        <div className="main-content">
          <div className="movie-poster">
            <img src={POSTER_URL} alt="산사나무 아래 포스터" className="poster-image" />
          </div>
          <div className="movie-info">
            <h2>영화 정보 <span role="img" aria-label="slate">🎬</span></h2>
            <div className="info-grid">
              <div className="info-item">
                <div className="info-label">감독</div>
                <div className="info-value">장이모우 (張藝謀)</div>
              </div>
              <div className="info-item">
                <div className="info-label">장르</div>
                <div className="info-value">로맨스, 드라마</div>
              </div>
              <div className="info-item">
                <div className="info-label">개봉년도</div>
                <div className="info-value">2010년</div>
              </div>
              <div className="info-item">
                <div className="info-label">러닝타임</div>
                <div className="info-value">114분</div>
              </div>
              <div className="info-item">
                <div className="info-label">국가</div>
                <div className="info-value">중국</div>
              </div>
              <div className="info-item">
                <div className="info-label">언어</div>
                <div className="info-value">중국어 (표준중국어)</div>
              </div>
            </div>
          </div>
        </div>
        {/* 줄거리 */}
        <div className="synopsis">
          <h3>🌸 줄거리</h3>
          <p>
            1970년대 중국 문화대혁명 시기, 도시에서 온 고등학생 <span className="highlight">징추</span>는 농촌 체험을 위해 시골마을에 내려간다. 
            그곳에서 지질학도인 <span className="highlight">라오싼</span>을 만나게 되고, 두 사람은 아름다운 산사나무 아래에서 순수한 사랑에 빠진다. 
            하지만 당시의 엄격한 사회 분위기와 계급의 벽, 그리고 예상치 못한 시련들이 두 사람의 사랑을 시험에 들게 한다. 
            장이모우 감독이 그려내는 순수하고 애틋한 첫사랑의 이야기는 관객들에게 깊은 감동과 여운을 남긴다.
            이 영화는 실화를 바탕으로 제작되어 더욱 진실성 있는 감동을 전달하며, 중국 현대사의 격동기를 배경으로 한 아름다운 러브스토리로 평가받고 있다.
          </p>
        </div>
        {/* 등장인물 */}
        <div className="characters">
          <h3>👥 주요 등장인물</h3>
          <div className="character-grid">
            <div className="character-card">
              <div className="character-avatar">
                <img src={CHARACTER_IMAGES.jingchu} alt="징추" />
              </div>
              <div className="character-name">징추 (靜秋)</div>
              <div className="actor-name">저우둥위 (周冬雨) 분</div>
              <div className="character-desc">
                도시에서 온 순수한 고등학생. 농촌 체험 중 라오싼을 만나 첫사랑에 빠진다. 
                성실하고 착한 성격의 소유자로, 가족에 대한 책임감이 강하다.
              </div>
            </div>
            <div className="character-card">
              <div className="character-avatar">
                <img src={CHARACTER_IMAGES.laosan} alt="라오싼" />
              </div>
              <div className="character-name">라오싼 (老三)</div>
              <div className="actor-name">두오둬 (窦骁) 분</div>
              <div className="character-desc">
                지질학을 전공하는 대학생. 징추에게 깊은 사랑을 느끼지만 
                사회적 제약과 개인적 비밀로 인해 고뇌한다. 따뜻하고 배려심 깊은 청년.
              </div>
            </div>
                         <div className="character-card">
               <div className="character-avatar">
                 <img 
                   src={CHARACTER_IMAGES.mother} 
                   alt="징추 어머니" 
                   onError={(e) => {
                     console.log('이미지 로딩 실패:', CHARACTER_IMAGES.mother);
                     e.currentTarget.style.display = 'none';
                   }}
                 />
               </div>
              <div className="character-name">징추 어머니</div>
              <div className="actor-name">사쳰 (奚春) 분</div>
              <div className="character-desc">
                딸을 사랑하지만 현실적인 면을 강조하는 어머니. 
                문화대혁명의 영향으로 신중한 삶을 살아가고 있다.
              </div>
            </div>
          </div>
        </div>
        {/* CTA 섹션 */}
        <div className="cta-section">
          <h2 style={{ color: 'white', marginBottom: 30, fontSize: '2rem' }}>
            📚 이제 이 아름다운 사랑 이야기의 <br />
            <span className="highlight" style={{ color: '#fff' }}>자막 번역에 참여해보세요!</span>
          </h2>
          <button
            className="cta-button"
            onClick={() => navigate('/subtitle-translation')}
          >
            🎬 자막 번역 하러가기
          </button>
        </div>
      </div>
    </div>
  );
};

export default SubtitleIntro;
